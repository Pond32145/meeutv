# meeutv — Random Video Chat

A random 1-to-1 video chat app built with Next.js (App Router) + a custom Socket.IO server for matchmaking and WebRTC signaling.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start   # production
```

## Features
- Age/rules gate (18+), camera + mic permission
- Random matching with Start / Next / Stop (Esc = Start/Next)
- Peer-to-peer WebRTC video/audio, text chat with typing indicator
- Gender and country filters, self-declared gender/country, partner country badge
- Camera/mic switching during a call, mirror, mute mic, mute stranger
- Report user → 3 reports within 1 hour = 15-minute IP ban
- Live online count, message rate limiting, TH/EN language, mobile layout

## Production notes
- Browsers only allow camera access on **HTTPS** (or localhost).
- About 10–20% of users sit behind NAT that STUN can't get through, so you need a **TURN** server (e.g. coturn).
  Set it up in `.env.local`:
  ```
  NEXT_PUBLIC_TURN_URL=turn:your-turn-host:3478
  NEXT_PUBLIC_TURN_USERNAME=...
  NEXT_PUBLIC_TURN_CREDENTIAL=...
  ```
- Matchmaking state lives in memory (single process). If you scale to multiple instances, use Redis plus the Socket.IO Redis adapter.
- Moderation, such as nudity detection, needs a separate service.

## Thailand-only
- UI is Thai only; users pick a province and can filter by region (north / northeast / central / east / west / south).
- Non-Thai visitors are blocked on the server using the country header from a CDN/proxy (`cf-ipcountry`, `x-vercel-ip-country`, or `x-country-code`). Put the site behind Cloudflare (or similar) for this to work; without such a header (e.g. local dev) everyone is allowed. Set `THAI_ONLY=0` to disable the check.
- A VPN can bypass geo-blocking; it is not a strict guarantee.
