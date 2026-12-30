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

## Setup
1. Use Node.js 20.9 or newer and install dependencies with `npm install`.
2. Create a Supabase project.
3. Open the Supabase SQL editor and run `supabase/migrations/0001_initial.sql`.
4. Copy `.env.example` to `.env.local`, then set `SUPABASE_URL` and the private `SUPABASE_SERVICE_ROLE_KEY`.
5. Run `npm run dev` and open `http://localhost:3000`.
6. Configure LiveKit environment variables to enable real voice/video rooms.

## Environment safety
- `SUPABASE_SERVICE_ROLE_KEY` and `LIVEKIT_API_SECRET` are server secrets. Never prefix them with `NEXT_PUBLIC_`, never commit them, and never paste them into client code.
- Rotate any secret that has been exposed.
- The SQL migration enables RLS and does not grant browser/anonymous table access. API routes use the server-only service-role client and check each session and membership.
- The in-memory frontend is not a substitute for a configured database. Without Supabase, authentication and synchronized data stay unavailable.

## What v1 includes
- Responsive desktop/mobile workspace and installable PWA manifest
- Username-only registration and login, password hashing, expiring server sessions and auth rate limiting
- Friend requests and direct conversations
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
