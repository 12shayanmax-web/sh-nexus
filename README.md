# NEXUS
**One space. Every connection.**  
A responsive, installable web app for private conversations, friends, communities, voice/video meetups and gaming coordination.

**Created by Shayan_ZP**

## Product principles
- One codebase and one account across desktop, tablet and mobile browsers.
- Responsive layouts adapt to screen size; capabilities and account data do not split into separate apps.
- Username + password authentication. No email field is required.
- No fake success states: the app reports when a backend or call provider is not configured.
- Private by default. Browser clients never receive the Supabase service-role key.

## Stack
- Next.js App Router, React and TypeScript
- Supabase PostgreSQL (server-only service-role access)
- bcrypt password hashing and opaque, HTTP-only session cookies
- LiveKit WebRTC rooms (optional until server credentials are configured)
- PWA manifest for install on supported browsers

## Deploy a database-free demo
A Render Blueprint is included in `render.yaml`. Connect this repository in Render and create the web service from the Blueprint. The first deployment needs no database or LiveKit environment variables; the app will offer the local demo login automatically. A free Render service may sleep when idle and needs a short wake-up on the next visit.

## Deploy to Cloudflare Workers

This repository uses the OpenNext Cloudflare adapter. In Cloudflare Workers Builds, use:

- Build command: `npx @opennextjs/cloudflare build`
- Deploy command: `npx @opennextjs/cloudflare deploy`
- Root directory: `/`
- Do not set a Pages-style static output directory; Wrangler reads `wrangler.jsonc` and deploys `.open-next/worker.js`.

The build requires Node.js 22.22 or newer. The database is optional for the demo build; without Supabase credentials, shared accounts and cross-device synchronization remain unavailable. Configure private environment variables in Cloudflare only when you are ready to connect those services.

## Setup
1. Use Node.js 22.22 or newer and install dependencies with `npm install`.
2. Create a Supabase project.
3. Open the Supabase SQL editor and run every SQL migration in `supabase/migrations/` in filename order (`0001`, then `0002`).
4. Copy `.env.example` to `.env.local`, then set `SUPABASE_URL` and the private `SUPABASE_SERVICE_ROLE_KEY`.
5. Run `npm run dev` and open `http://localhost:3000`.
6. Configure LiveKit environment variables to enable real voice/video rooms.

## Environment safety
- `SUPABASE_SERVICE_ROLE_KEY` and `LIVEKIT_API_SECRET` are server secrets. Never prefix them with `NEXT_PUBLIC_`, never commit them, and never paste them into client code.
- Rotate any secret that has been exposed.
- The SQL migration enables RLS and does not grant browser/anonymous table access. API routes use the server-only service-role client and check each session and membership.
- Demo mode stores its sample accounts and content in the current browser's local storage only. This is for UI/flow testing, not a production authentication or synchronization system.

## Test without a database (Demo mode)
1. Deploy/build the app normally; no Supabase environment variables are required just to preview it.
2. Open the app and choose **ورود سریع به محیط آزمایشی**.
3. The seeded demo account includes sample friends, a pending request, a conversation, a community, a text/voice channel and a gaming party.
4. You can add demo friends (`mika` or `daniyal`), accept the incoming request from `nika`, start direct chats, create a group chat by entering multiple accepted usernames separated with commas (for example `armin,nika`), message, create communities/channels and gaming parties.
5. Demo data is stored in that browser's local storage only. It is not shared with other devices/users. Use the Demo banner's reset action to clear it.
6. NEXUS Meet in Demo mode is a local device preview only; it checks the current device's camera, microphone and screen-sharing permissions. It does not connect to another participant.

Normal username registration/login also falls back to local demo accounts if the server responds that the database is not configured. These demo credentials are browser-local and are not production accounts.

## What v1 includes
- Responsive desktop/mobile workspace and installable PWA manifest
- Username-only registration and login, password hashing, expiring server sessions and auth rate limiting
- Friend requests, direct chats and group conversations with accepted friends
- Persisted private messages and community text-channel messages with membership checks
- Community creation, invite codes, membership and text/voice channel records
- Gaming party creation, join and ready status
- LiveKit token endpoint and in-call audio/video controls when credentials exist
- Community creation, invite-code joining and member-only text channels; advanced roles, moderation and voice-channel orchestration are follow-on milestones

## Checks
- `npm run typecheck`
- `npm run lint`
- `npm run build`

Browser support for media features depends on the browser, device permissions, HTTPS and network. PWA installation prompts and screen sharing vary by platform.
