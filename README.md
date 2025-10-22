# Simple Next.js Chat (Socket.IO + Upstash Redis)

Local, single-room chat built with Next.js, Socket.IO and Upstash Redis for message history.

Quick start

1. Copy the provided `.env.example` to `.env` and fill your Upstash variables.
2. Install dependencies:

```powershell
npm install
```

3. Run in dev mode:

```powershell
npm run dev
```

4. Open two different Chrome profiles and visit `http://localhost:3000` in each to chat.

Notes
- Messages are stored in Upstash Redis list `chat:room:main:messages` (last 1000 trimmed).
- If Redis is not configured the app still works, but history won't persist.
