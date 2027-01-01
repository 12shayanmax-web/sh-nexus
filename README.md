# NEXUS
**One space. Every connection.**  
A responsive, installable web app for private conversations, friends, communities, voice/video meetups and gaming coordination.

**Created by Shayan_ZP**

## Current database-free mode
NEXUS currently runs in local demo mode while a replacement database is being selected.
- Username and password accounts are stored in the current browser only.
- Friends, conversations, communities, channels and gaming parties are local demo data.
- Data does not sync between users, browsers or devices.
- Clearing browser storage removes local demo accounts and content.
- LiveKit is kept as a separate integration, but real multi-user calls require server-side authentication and LiveKit credentials. The current local demo uses a device preview only.

## Stack
- Next.js App Router, React and TypeScript
- Browser-local demo store for temporary testing
- LiveKit WebRTC client/server SDK retained for a future real-time integration
- PWA manifest for install on supported browsers

## Setup
1. Use Node.js 22.22 or newer.
2. Run `npm install`.
3. Run `npm run dev` and open `http://localhost:3000`.
4. Use the demo login or create a browser-local account.

## Deployment
Build command: `npm install && npm run build`  
Start command: `npm run start`

No database environment variables are required for the current local demo. A database adapter and secure shared authentication must be added before enabling cross-device accounts, shared messages or real multi-user rooms.

## Checks
- `npm run typecheck`
- `npm run lint`
- `npm run build`
