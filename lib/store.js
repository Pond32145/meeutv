// Matchmaking + moderation state, kept in Redis so it works on stateless (serverless) hosts.
// `redis` is an Upstash-style client; `publish(userId, eventName, data)` delivers a realtime event.
import { PROVINCE_REGION } from './data.js';

const USER_TTL_S = 300;   // a user record lives this long without being touched
const SEEN_TTL_S = 45;    // heartbeat key: missing => the client is gone (tolerates throttled background tabs)
const RECENT_S = 5;       // don't instantly rematch with the person you just skipped
const REPORTS_TO_BAN = 3;
const REPORT_WINDOW_MS = 60 * 60 * 1000;
const BAN_S = 15 * 60;
const GENDERS = new Set(['male', 'female', 'any']);
const REGION_KEYS = new Set(['north', 'northeast', 'central', 'east', 'west', 'south']);

const userKey = (id) => `u:${id}`;
const seenKey = (id) => `seen:${id}`;
const clean = (v, max = 8) => (typeof v === 'string' ? v.slice(0, max) : '');

export function sanitizeOpts(opts = {}) {
  const p = opts.profile || {};
  const f = opts.filter || {};
  const province = PROVINCE_REGION[p.province] ? p.province : '';
  return {
    profile: {
      gender: GENDERS.has(p.gender) && p.gender !== 'any' ? p.gender : 'unspecified',
      province,
      region: PROVINCE_REGION[province] || '',
    },
    filter: {
      gender: GENDERS.has(f.gender) ? f.gender : 'any',
      region: REGION_KEYS.has(f.region) ? f.region : 'any',
    },
  };
}

const wants = (a, b) =>
  (a.filter.gender === 'any' || a.filter.gender === b.profile.gender) &&
  (a.filter.region === 'any' || a.filter.region === b.profile.region);

const blank = (id, ip) => ({
  id, ip, status: 'idle', partner: null, pairId: null,
  profile: { gender: 'unspecified', province: '', region: '' },
  filter: { gender: 'any', region: 'any' },
});

export function createStore({ redis, publish, now = () => Date.now(), blockSameIp = false }) {
  const load = async (id) => (await redis.get(userKey(id))) || null;
  const save = (u) => redis.set(userKey(u.id), u, { ex: USER_TTL_S });
  const getOrCreate = async (id, ip) => {
    const u = (await load(id)) || blank(id, ip);
    u.ip = ip;
    return u;
  };

  async function bannedUntil(ip) {
    const until = Number(await redis.get(`ban:${ip}`)) || 0;
    return until > now() ? until : 0;
  }

  async function compatible(a, b) {
    if (a.id === b.id) return false;
    if (blockSameIp && a.ip === b.ip) return false;
    if (await redis.exists(`recent:${a.id}:${b.id}`)) return false;
    return wants(a, b) && wants(b, a);
  }

  async function pair(a, b) {
    const pairId = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    a.status = b.status = 'chatting';
    a.partner = b.id;
    b.partner = a.id;
    a.pairId = b.pairId = pairId;
    await Promise.all([save(a), save(b)]);
    await Promise.all([
      publish(a.id, 'matched', { pairId, initiator: true, partner: { province: b.profile.province } }),
      publish(b.id, 'matched', { pairId, initiator: false, partner: { province: a.profile.province } }),
    ]);
  }

  /** Look for a waiting partner. Claiming uses ZREM (atomic: only one caller can remove an entry). */
  async function tryMatch(me) {
    const ids = (await redis.zrange('queue', 0, 49)).filter((id) => id !== me.id);
    if (!ids.length) return false;
    const vals = await redis.mget(...ids.map(userKey), ...ids.map(seenKey));
    for (let i = 0; i < ids.length; i++) {
      const cand = vals[i];
      const alive = vals[ids.length + i];
      if (!cand || !alive || cand.status !== 'waiting') {
        await redis.zrem('queue', ids[i]); // stale entry
        continue;
      }
      if (!(await compatible(me, cand))) continue;
      // Two users scanning each other at the same moment: only one of them may proceed.
      const lock = [me.id, cand.id].sort().join(':');
      if (!(await redis.set(`lock:${lock}`, 1, { nx: true, ex: 5 }))) continue;
      if ((await redis.zrem('queue', cand.id)) !== 1) continue; // someone else took them
      if ((await redis.zrem('queue', me.id)) !== 1) {
        // someone took me meanwhile: give the candidate back
        await redis.zadd('queue', { score: now(), member: cand.id });
        return false;
      }
      await pair(cand, me);
      return true;
    }
    return false;
  }

  async function enqueue(u) {
    if (u.status === 'chatting') return;
    u.status = 'waiting';
    await save(u);
    await redis.zadd('queue', { nx: true }, { score: now(), member: u.id });
    await publish(u.id, 'searching', null);
    await tryMatch(u);
  }

  async function endPair(u, reason) {
    if (!u.partner) return;
    const otherId = u.partner;
    await Promise.all([
      redis.set(`recent:${u.id}:${otherId}`, 1, { ex: RECENT_S }),
      redis.set(`recent:${otherId}:${u.id}`, 1, { ex: RECENT_S }),
    ]);
    const other = await load(otherId);
    if (other && other.partner === u.id) {
      other.partner = null;
      other.pairId = null;
      other.status = 'idle';
      await save(other);
      await publish(otherId, 'partner-left', { reason });
    }
    u.partner = null;
    u.pairId = null;
    u.status = 'idle';
  }

  return {
    /** find / next: leave the current partner (if any) and start searching. */
    async find(id, ip, opts, hasOpts = true) {
      const u = await getOrCreate(id, ip);
      if (hasOpts) Object.assign(u, sanitizeOpts(opts));
      await endPair(u, 'skipped');
      const until = await bannedUntil(ip);
      if (until) {
        u.status = 'idle';
        await save(u);
        await redis.zrem('queue', id);
        await publish(id, 'banned', { until });
        return { ok: true };
      }
      await enqueue(u);
      return { ok: true };
    },

    async stop(id) {
      const u = await load(id);
      if (!u) return { ok: true };
      await endPair(u, 'stopped');
      await redis.zrem('queue', id);
      u.status = 'idle';
      await save(u);
      return { ok: true };
    },

    /** Relay WebRTC signaling to the current partner of the same pair only. */
    async signal(id, msg) {
      const u = await load(id);
      if (!u || !u.partner || !msg || msg.pairId !== u.pairId) return { ok: false };
      await publish(u.partner, 'signal', { pairId: u.pairId, sdp: msg.sdp, candidate: msg.candidate });
      return { ok: true };
    },

    async chat(id, text) {
      const u = await load(id);
      if (!u || !u.partner || typeof text !== 'string') return { ok: false, error: 'no-partner' };
      const n = await redis.incr(`rl:${id}`);
      if (n === 1) await redis.expire(`rl:${id}`, 5);
      if (n > 8) {
        await publish(id, 'rate-limited', null);
        return { ok: false, error: 'rate-limited' };
      }
      const body = text.trim().slice(0, 500);
      if (!body) return { ok: false, error: 'empty' };
      await publish(u.partner, 'chat', body);
      return { ok: true };
    },

    async typing(id, on) {
      const u = await load(id);
      if (u?.partner) await publish(u.partner, 'typing', !!on);
      return { ok: true };
    },

    async report(id, ip, reason) {
      const u = await load(id);
      if (!u || !u.partner) return { ok: false };
      const target = await load(u.partner);
      if (!target) return { ok: false };
      const t = now();
      const rkey = `rep:${target.ip}`;
      await redis.zremrangebyscore(rkey, 0, t - REPORT_WINDOW_MS);
      await redis.zadd(rkey, { score: t, member: `${ip}|${id}` });
      await redis.expire(rkey, REPORT_WINDOW_MS / 1000);
      const count = await redis.zcard(rkey);
      console.log(`[report] ${target.ip} reason=${clean(reason, 32)} count=${count}`);
      if (count >= REPORTS_TO_BAN) {
        const until = t + BAN_S * 1000;
        await redis.set(`ban:${target.ip}`, until, { ex: BAN_S });
        await redis.del(rkey);
        await endPair(u, 'reported');
        await save(u);
        await publish(target.id, 'banned', { until });
      }
      await publish(id, 'report-ok', null);
      return { ok: true };
    },

    /** Heartbeat: keeps the user "alive", retries matching, detects a vanished partner. */
    async ping(id, ip) {
      const t = now();
      await Promise.all([
        redis.set(seenKey(id), t, { ex: SEEN_TTL_S }),
        redis.zadd('online', { score: t, member: id }),
      ]);
      const u = await load(id);
      let status = 'idle';
      if (u) {
        status = u.status;
        if (u.status === 'chatting' && u.partner) {
          if (!(await redis.exists(seenKey(u.partner)))) {
            await endPair(u, 'disconnected');
            await save(u);
            status = 'idle';
            await publish(id, 'partner-left', { reason: 'disconnected' });
          }
        } else if (u.status === 'waiting') {
          u.ip = ip;
          await tryMatch(u);
        }
      }
      if (Math.random() < 0.05) await redis.zremrangebyscore('online', 0, t - 5 * 60 * 1000);
      const online = await redis.zcount('online', t - SEEN_TTL_S * 1000, '+inf');
      return { online, status };
    },

    /** Tab closed (sendBeacon). */
    async leave(id) {
      const u = await load(id);
      if (u) {
        await endPair(u, 'disconnected');
        await redis.del(userKey(id));
      }
      await Promise.all([redis.zrem('queue', id), redis.zrem('online', id), redis.del(seenKey(id))]);
      return { ok: true };
    },
  };
}
