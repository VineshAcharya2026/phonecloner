# PHONE CLONER

Authorized Android phone migration platform. Move contacts, photos, videos, documents, and supported phone data to a new device you own — with explicit pairing and permission consent.

## Stack

- **Frontend:** Next.js, React, TypeScript, Tailwind, Lucide, Framer Motion
- **Backend:** Node.js, Express MVC, JWT, WebSockets, WebRTC signaling
- **Database:** MySQL (preferred) or local sql.js SQLite fallback
- **Android:** Kotlin companion for contacts/media and restricted SMS/call-log paths

## Quick start

```bash
cd backend
npm install
npm run migrate
npm run seed
npm run dev

# new terminal
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

Demo login: `user@phonecloner.local` / `ChangeMe!User1`

## Migration flow

1. **Connect** – create a migration session  
2. **Pair** – source code for old phone + QR/join link for new phone  
3. **Permissions** – per-capability consent UI  
4. **Select** – choose categories + explicit file picks  
5. **Transfer** – live WebSocket progress dashboard  
6. **Complete** – history + settings  

SMS and call history are **companion-only** (browsers cannot access them). No silent permissions, no surveillance features.

## Cloudflare production

```bash
node scripts/gen-prod-secrets.mjs
# fill deploy/cloudflare/.env.production.example → backend/.env
# fill deploy/cloudflare/frontend.env.production.example → frontend/.env.production
# follow docs/CLOUDFLARE.md (Tunnel recommended)
```

## Docs

- [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md) — Cloudflare Tunnel / Pages deploy
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/API.md](docs/API.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
