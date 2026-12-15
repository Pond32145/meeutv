# meeutv — Random Video Chat

A Thai-only random 1-to-1 video chat built with Next.js (App Router). It runs on Vercel (serverless):

- **Upstash Redis** keeps matchmaking state (queue, pairs, bans, reports).
- **Ably** delivers realtime events (matched, WebRTC signaling, chat, typing).
- Next.js **API routes** (`app/api/[action]/route.js`) receive commands (find / next / stop / signal / chat / typing / report / ping).
- Video and audio go peer-to-peer over WebRTC.

## Deploy on Vercel

1. Push this repo to GitHub and import it in Vercel.
2. **Upstash Redis**: Vercel project → Storage / Marketplace → add *Upstash Redis*. It adds `KV_REST_API_URL` / `KV_REST_API_TOKEN` (the app reads these or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
3. **Ably**: create a free account and an app at ably.com, then copy a key that has the *Publish* and *Subscribe* capabilities (the app only publishes from the server; browsers get a token limited to their own channel). Add it in Vercel → Settings → Environment Variables as `ABLY_API_KEY`.
4. Optional: `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, `NEXT_PUBLIC_TURN_CREDENTIAL` (see below), `THAI_ONLY=0`, `BLOCK_SAME_IP=1`.
5. Redeploy. `NEXT_PUBLIC_*` values are baked in at build time.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in ABLY_API_KEY and the Upstash values
npm run dev                  # http://localhost:3000
```

Local dev still needs a real Ably key and an Upstash Redis database (both have free plans).

## Features
- Age/rules gate (18+), camera + mic permission
- Random matching with Next / Stop (Esc = skip)
- Peer-to-peer WebRTC video/audio, text chat with typing indicator
- Gender and region filters, self-declared gender/province
- Camera/mic switching, mirror, themes (light / dark / system + accent colours)
- Report user → 3 reports within 1 hour = 15-minute IP ban
- Live online count, message rate limiting, mobile layout

## Notes
- Browsers only allow camera access on **HTTPS** (or localhost).
- About 10–20% of users sit behind NAT that STUN can't get through, so you need a **TURN** server (e.g. coturn) for them. Set `NEXT_PUBLIC_TURN_URL=turn:your-turn-host:3478`, `NEXT_PUBLIC_TURN_USERNAME`, `NEXT_PUBLIC_TURN_CREDENTIAL`.
- Presence is a heartbeat (every 15 s, every 2.5 s while searching). A closed tab is detected immediately through `sendBeacon`; a crashed one within ~90 s.
- Free plans of Ably/Upstash have message and request quotas; check current limits before launch.
- Moderation, such as nudity detection, needs a separate service.

## Thailand-only
- The UI is Thai only; users pick a province and can filter by region (north / northeast / central / east / west / south).
- Non-Thai visitors are blocked with the country header the host adds (`x-vercel-ip-country` on Vercel, or `cf-ipcountry`, `x-country-code`). Without a header (local dev) everyone is allowed. Set `THAI_ONLY=0` to disable the check.
- A VPN can bypass geo-blocking; it is not a strict guarantee.
