// Custom server: Next.js + Socket.IO (matchmaking + WebRTC signaling)
import { createServer } from 'node:http';
import next from 'next';
import { Server } from 'socket.io';
import { PROVINCE_REGION } from './lib/data.js';

const dev = process.env.NODE_ENV !== 'production';
const port = Number(process.env.PORT) || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();
await app.prepare();

const httpServer = createServer((req, res) => handle(req, res));
// CORS_ORIGIN: comma-separated site origins allowed to connect (needed only when the web page is hosted elsewhere, e.g. Vercel)
const corsOrigin = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : false;
const io = new Server(httpServer, { maxHttpBufferSize: 1e5, destroyUpgrade: false, cors: corsOrigin ? { origin: corsOrigin } : undefined });

// Let Next.js handle its own websocket upgrades (dev HMR)
const nextUpgrade = app.getUpgradeHandler?.();
if (nextUpgrade) {
  httpServer.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith('/socket.io')) nextUpgrade(req, socket, head);
  });
}

// ---- state ----------------------------------------------------------------
/** @type {Map<string, {socket:any, ip:string, status:'idle'|'waiting'|'chatting', partner:string|null, pairId:string|null, profile:any, filter:any, recent:Map<string,number>, msgTimes:number[]}>} */
const users = new Map();
/** @type {string[]} waiting queue of socket ids */
let queue = [];
/** ip -> banned-until timestamp */
const bans = new Map();
/** ip -> Map<reporterKey, timestamp> */
const reports = new Map();

const REPORTS_TO_BAN = 3;
const REPORT_WINDOW_MS = 60 * 60 * 1000;
const BAN_MS = 15 * 60 * 1000;
const RECENT_PARTNER_MS = 5000; // avoid instant rematch with the person you just skipped
const GENDERS = new Set(['male', 'female', 'any']);

const clean = (v, max = 8) => (typeof v === 'string' ? v.slice(0, max) : '');
const getIp = (s) =>
  String(s.handshake.headers['x-forwarded-for'] || s.handshake.address || '')
    .split(',')[0]
    .trim();

const REGION_KEYS = new Set(['north', 'northeast', 'central', 'east', 'west', 'south']);

function sanitizeOpts(opts = {}) {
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

function wants(a, b) {
  const g = a.filter.gender === 'any' || a.filter.gender === b.profile.gender;
  const r = a.filter.region === 'any' || a.filter.region === b.profile.region;
  return g && r;
}

function compatible(a, b) {
  if (a === b || a.ip === b.ip && process.env.BLOCK_SAME_IP === '1') return false;
  const now = Date.now();
  if ((a.recent.get(b.socket.id) || 0) > now || (b.recent.get(a.socket.id) || 0) > now) return false;
  return wants(a, b) && wants(b, a);
}

function isBanned(u) {
  const until = bans.get(u.ip) || 0;
  if (until > Date.now()) return until;
  if (until) bans.delete(u.ip);
  return 0;
}

function removeFromQueue(id) {
  queue = queue.filter((q) => q !== id);
}

function pair(a, b) {
  removeFromQueue(a.socket.id);
  removeFromQueue(b.socket.id);
  const pairId = Math.random().toString(36).slice(2, 10);
  a.status = b.status = 'chatting';
  a.partner = b.socket.id;
  b.partner = a.socket.id;
  a.pairId = b.pairId = pairId;
  a.socket.emit('matched', { pairId, initiator: true, partner: { province: b.profile.province } });
  b.socket.emit('matched', { pairId, initiator: false, partner: { province: a.profile.province } });
}

function enqueue(u) {
  if (u.status === 'chatting') return;
  for (const id of queue) {
    const other = users.get(id);
    if (other && other.status === 'waiting' && compatible(u, other)) {
      pair(other, u);
      return;
    }
  }
  u.status = 'waiting';
  if (!queue.includes(u.socket.id)) queue.push(u.socket.id);
  u.socket.emit('searching');
}

function endPair(u, reason) {
  if (!u.partner) return;
  const other = users.get(u.partner);
  const until = Date.now() + RECENT_PARTNER_MS;
  u.recent.set(u.partner, until);
  if (other) {
    other.recent.set(u.socket.id, until);
    other.partner = null;
    other.pairId = null;
    other.status = 'idle';
    other.socket.emit('partner-left', { reason });
  }
  u.partner = null;
  u.pairId = null;
  u.status = 'idle';
}

// Periodically retry matching waiting users (e.g. after the "recent partner" cooldown expires)
setInterval(() => {
  const waiting = queue.map((id) => users.get(id)).filter((u) => u && u.status === 'waiting');
  for (let i = 0; i < waiting.length; i++) {
    const a = waiting[i];
    if (a.status !== 'waiting') continue;
    for (let j = i + 1; j < waiting.length; j++) {
      const b = waiting[j];
      if (b.status === 'waiting' && compatible(a, b)) { pair(a, b); break; }
    }
  }
}, 1000);

let onlineTimer = null;
function broadcastOnline() {
  if (onlineTimer) return;
  onlineTimer = setTimeout(() => {
    onlineTimer = null;
    io.emit('online', users.size);
  }, 500);
}

// ---- sockets ---------------------------------------------------------------
// Thailand-only: relies on the country header set by a CDN/proxy (Cloudflare, Vercel...).
// Requests with no header (local dev) are allowed. Set THAI_ONLY=0 to disable.
function isThai(socket) {
  const h = socket.handshake.headers;
  const c = String(h['cf-ipcountry'] || h['x-vercel-ip-country'] || h['x-country-code'] || '').toUpperCase();
  return !c || c === 'XX' || c === 'T1' || c === 'TH';
}

io.on('connection', (socket) => {
  if (process.env.THAI_ONLY !== '0' && !isThai(socket)) {
    socket.emit('geo-blocked');
    return socket.disconnect(true);
  }
  const u = {
    socket,
    ip: getIp(socket),
    status: 'idle',
    partner: null,
    pairId: null,
    profile: { gender: 'unspecified', province: '', region: '' },
    filter: { gender: 'any', region: 'any' },
    recent: new Map(),
    msgTimes: [],
  };
  users.set(socket.id, u);
  socket.emit('online', users.size);
  broadcastOnline();

  socket.on('find', (opts) => {
    const until = isBanned(u);
    if (until) return socket.emit('banned', { until });
    Object.assign(u, sanitizeOpts(opts));
    endPair(u, 'skipped');
    enqueue(u);
  });

  socket.on('next', (opts) => {
    const until = isBanned(u);
    endPair(u, 'skipped');
    if (until) return socket.emit('banned', { until });
    if (opts) Object.assign(u, sanitizeOpts(opts));
    enqueue(u);
  });

  socket.on('stop', () => {
    endPair(u, 'stopped');
    removeFromQueue(socket.id);
    u.status = 'idle';
  });

  // Relay WebRTC signaling only to the current partner of the same pair
  socket.on('signal', (msg) => {
    if (!u.partner || !msg || msg.pairId !== u.pairId) return;
    const other = users.get(u.partner);
    if (other) other.socket.emit('signal', { pairId: u.pairId, sdp: msg.sdp, candidate: msg.candidate });
  });

  socket.on('chat', (text, ack) => {
    const done = typeof ack === 'function' ? ack : () => {};
    if (!u.partner || typeof text !== 'string') return done({ ok: false, error: 'no-partner' });
    const now = Date.now();
    u.msgTimes = u.msgTimes.filter((t) => now - t < 5000);
    if (u.msgTimes.length >= 8) {
      socket.emit('rate-limited');
      return done({ ok: false, error: 'rate-limited' });
    }
    u.msgTimes.push(now);
    const body = text.trim().slice(0, 500);
    if (!body) return done({ ok: false, error: 'empty' });
    const target = users.get(u.partner);
    if (!target) return done({ ok: false, error: 'no-partner' });
    target.socket.emit('chat', body);
    done({ ok: true });
  });

  socket.on('typing', (on) => {
    if (u.partner) users.get(u.partner)?.socket.emit('typing', !!on);
  });

  socket.on('report', (reason) => {
    if (!u.partner) return;
    const target = users.get(u.partner);
    if (!target) return;
    const now = Date.now();
    const list = reports.get(target.ip) || new Map();
    for (const [k, t] of list) if (now - t > REPORT_WINDOW_MS) list.delete(k);
    list.set(u.ip + '|' + socket.id, now);
    reports.set(target.ip, list);
    console.log(`[report] ${target.ip} reason=${clean(reason, 32)} count=${list.size}`);
    if (list.size >= REPORTS_TO_BAN) {
      const until = now + BAN_MS;
      bans.set(target.ip, until);
      reports.delete(target.ip);
      endPair(u, 'reported');
      target.socket.emit('banned', { until });
    }
    socket.emit('report-ok');
  });

  socket.on('disconnect', () => {
    endPair(u, 'disconnected');
    removeFromQueue(socket.id);
    users.delete(socket.id);
    broadcastOnline();
  });
});

httpServer.listen(port, () => {
  console.log(`> Ready on http://localhost:${port} (${dev ? 'dev' : 'prod'})`);
});
