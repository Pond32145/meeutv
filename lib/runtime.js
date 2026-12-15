// Server-side wiring: Upstash Redis (state) + Ably REST (realtime delivery).
import { Redis } from '@upstash/redis';
import { createHttpClient } from '@ably/pubsub-server';
import { createStore } from './store.js';

function build() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  const key = process.env.ABLY_API_KEY;
  const missing = [!url && 'UPSTASH_REDIS_REST_URL', !token && 'UPSTASH_REDIS_REST_TOKEN', !key && 'ABLY_API_KEY'].filter(Boolean);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);

  const redis = new Redis({ url, token });
  const ably = createHttpClient({ key });
  const publish = (id, name, data) =>
    ably.channels.get(`user:${id}`).publish(name, data).catch((e) => console.warn('publish failed', name, e?.message));
  return { ably, store: createStore({ redis, publish, blockSameIp: process.env.BLOCK_SAME_IP === '1' }) };
}

export const getRuntime = () => (globalThis.__meeutv ??= build());

// Thailand-only: relies on the country header set by the host (Vercel / Cloudflare).
// No header (local dev) => allowed. THAI_ONLY=0 disables the check.
export function isThai(headers) {
  if (process.env.THAI_ONLY === '0') return true;
  const c = String(headers.get('x-vercel-ip-country') || headers.get('cf-ipcountry') || headers.get('x-country-code') || '').toUpperCase();
  return !c || c === 'XX' || c === 'T1' || c === 'TH';
}
