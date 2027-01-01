# NEXUS
**One space. Every connection.**  
A responsive, installable web app for conversations, friends, communities, live meetups and gaming coordination.

**Created by Shayan_ZP**

## Current data and account mode
NEXUS currently uses a browser-local demo account while a shared database and server-side account system are being selected.
- Accounts, friends, conversations, communities, channels and gaming parties are stored in the current browser only.
- This data does not sync between users, browsers or devices.
- Clearing browser storage removes local demo accounts and content.
- The browser-local demo account is not a production authentication system.

## LiveKit real-time rooms
LiveKit voice, camera and screen sharing use a server-generated, short-lived access token.
Configure these environment variables on the server only:
- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

The API secret must never be exposed to browser code or committed to the repository. Tokens expire after 15 minutes. Current rooms use guest identities because shared account authentication has not been connected yet. Anyone who knows a room ID can currently request access to that room, so this is a testing-stage guest-room flow, not a private production authorization system. Add shared authentication and room membership checks before treating rooms as private.

## Stack
- Next.js App Router, React and TypeScript
- Browser-local demo store for temporary account and community testing
- LiveKit browser and server SDKs for real-time audio/video
- PWA manifest for install on supported browsers

## Setup
1. Use Node.js 22.22 or newer.
2. Run `npm install`.
3. Run `npm run dev` and open `http://localhost:3000`.
4. Use the demo login or create a browser-local account.
5. Set the three LiveKit environment variables to test cross-device rooms.

## Deployment
Build command: `npm install && npm run build`  
Start command: `npm run start`

No database environment variables are required for the browser-local demo. A shared database and server-side authentication adapter are still needed for synchronized accounts, messages, friend lists, communities and private room authorization.

## Checks
- `npm run typecheck`
- `npm run lint`
- `npm run build`
