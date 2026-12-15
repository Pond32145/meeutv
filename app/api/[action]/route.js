import { NextResponse } from 'next/server';
import { getRuntime, isThai } from '../../../lib/runtime.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ID_RE = /^[\w-]{8,64}$/;
const getIp = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

export async function POST(req, { params }) {
  const { action } = await params;
  let body = {};
  try { body = JSON.parse(await req.text()); } catch {}
  const id = body.id;
  if (typeof id !== 'string' || !ID_RE.test(id)) return NextResponse.json({ error: 'bad-id' }, { status: 400 });
  if (!isThai(req.headers)) return NextResponse.json({ error: 'geo-blocked' }, { status: 403 });

  try {
    const { store, ably } = getRuntime();
    const ip = getIp(req);
    const data = body.data;
    switch (action) {
      case 'token':
        // The browser may only listen to its own channel; everything else goes through these routes.
        return NextResponse.json(await ably.auth.createTokenRequest({
          clientId: id,
          capability: { [`user:${id}`]: ['subscribe'] },
          ttl: 60 * 60 * 1000,
        }));
      case 'find': return NextResponse.json(await store.find(id, ip, data));
      case 'next': return NextResponse.json(await store.find(id, ip, data, !!data));
      case 'stop': return NextResponse.json(await store.stop(id));
      case 'signal': return NextResponse.json(await store.signal(id, data));
      case 'chat': return NextResponse.json(await store.chat(id, data));
      case 'typing': return NextResponse.json(await store.typing(id, data));
      case 'report': return NextResponse.json(await store.report(id, ip, data));
      case 'ping': return NextResponse.json(await store.ping(id, ip));
      case 'leave': return NextResponse.json(await store.leave(id));
      default: return NextResponse.json({ error: 'not-found' }, { status: 404 });
    }
  } catch (err) {
    console.error(`[api/${action}]`, err);
    return NextResponse.json({ error: 'server-error' }, { status: 500 });
  }
}
