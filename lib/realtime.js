'use client';
// Browser side: a tiny socket-like object (on / emit / timeout / disconnect) built on
//  - Ably (receive events pushed by the server on this user's private channel)
//  - fetch to /api/* (send commands)
import { createClient } from '@ably/pubsub-device';

const PING_IDLE_MS = 15000;
const PING_SEARCHING_MS = 2500;

function getId() {
  try {
    let v = sessionStorage.getItem('mt_id');
    if (!v) { v = crypto.randomUUID(); sessionStorage.setItem('mt_id', v); }
    return v;
  } catch {
    return crypto.randomUUID();
  }
}

export function createRealtime() {
  const id = getId();
  const handlers = {};
  const fire = (ev, data) => (handlers[ev] || []).slice().forEach((fn) => fn(data));
  let closed = false;
  let ready = false;
  let waiters = [];
  let searching = false;
  let lastFind = null;
  let pingTimer = null;

  const whenReady = () => (ready ? Promise.resolve() : new Promise((r) => waiters.push(r)));

  async function post(action, data, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`/api/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, data }),
        signal: ctrl.signal,
      });
      if (res.status === 403) { fire('geo-blocked'); throw new Error('geo-blocked'); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(t);
    }
  }

  const rt = createClient({
    clientId: id,
    authCallback: async (_params, cb) => {
      try {
        const res = await fetch('/api/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        if (res.status === 403) { fire('geo-blocked'); return cb('geo-blocked', null); }
        if (!res.ok) return cb(`token HTTP ${res.status}`, null);
        cb(null, await res.json());
      } catch (e) {
        cb(String(e?.message || e), null);
      }
    },
  });

  const channel = rt.channels.get(`user:${id}`);
  channel.subscribe((m) => {
    if (m.name === 'matched' || m.name === 'banned' || m.name === 'partner-left') searching = false;
    fire(m.name, m.data);
  });

  function schedulePing(ms) {
    clearTimeout(pingTimer);
    if (closed) return;
    pingTimer = setTimeout(doPing, ms);
  }
  async function doPing() {
    if (closed || !ready) return;
    try {
      const r = await post('ping');
      if (typeof r?.online === 'number') fire('online', r.online);
      // our search request got lost (e.g. network blip): send it again
      if (searching && lastFind && r?.status === 'idle') post(lastFind.type, lastFind.data).catch(() => {});
    } catch { /* next tick will retry */ }
    schedulePing(searching ? PING_SEARCHING_MS : PING_IDLE_MS);
  }

  rt.connection.on('connected', async () => {
    try { await channel.attach(); } catch { return; }
    if (closed) return;
    ready = true;
    waiters.forEach((r) => r());
    waiters = [];
    fire('connect');
    doPing();
  });
  rt.connection.on(['disconnected', 'suspended', 'failed'], () => {
    if (!ready && !closed) fire('connect_error');
    ready = false;
    clearTimeout(pingTimer);
    fire('disconnect');
  });

  const leave = () => navigator.sendBeacon?.('/api/leave', new Blob([JSON.stringify({ id })], { type: 'application/json' }));
  window.addEventListener('pagehide', leave);

  const api = {
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return api; },
    emit(ev, data, ack, timeoutMs) {
      whenReady().then(async () => {
        if (closed) return;
        if (ev === 'find' || ev === 'next') {
          searching = true;
          lastFind = { type: ev, data };
          schedulePing(PING_SEARCHING_MS);
        }
        if (ev === 'stop') { searching = false; lastFind = null; }
        try {
          const res = await post(ev, data, timeoutMs);
          ack?.(null, res);
        } catch (err) {
          ack?.(err);
        }
      });
      return api;
    },
    /** timeout(ms).emit(event, data, (err, res) => ...) */
    timeout(ms) {
      return { emit: (ev, data, ack) => api.emit(ev, data, ack, ms) };
    },
    disconnect() {
      if (closed) return;
      closed = true;
      clearTimeout(pingTimer);
      window.removeEventListener('pagehide', leave);
      leave();
      try { rt.close(); } catch {}
    },
  };
  return api;
}
