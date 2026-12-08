# Deploy Phone Cloner with Cloudflare

Phone Cloner needs a **Node.js API + WebSockets + MySQL**. Cloudflare is used for **DNS, SSL, and Tunnel/CDN**. The API does not run on Workers as-is.

## Recommended architecture

```text
https://phone.yourdomain.com      → Next.js frontend (Tunnel or Pages)
https://api.phone.yourdomain.com  → Node API + /ws (Tunnel or VPS)
MySQL                             → managed DB or same VPS
```

## Option A — Cloudflare Tunnel (fastest)

Runs on any always-on machine (VPS or home server).

### 1. Prepare secrets

```bash
node scripts/gen-prod-secrets.mjs
```

Copy `deploy/cloudflare/.env.production.example` → `backend/.env` and fill values.

Frontend env (`frontend/.env.production`):

```env
NEXT_PUBLIC_API_URL=https://api.phone.yourdomain.com/api/v1
NEXT_PUBLIC_WS_URL=wss://api.phone.yourdomain.com/ws
```

### 2. Start apps on the origin

```bash
# terminal 1
cd backend && npm ci && npm run migrate && npm run seed && npm run build && npm start

# terminal 2
cd frontend && npm ci && npm run build && npm start
```

### 3. Install and configure cloudflared

```bash
cloudflared tunnel login
cloudflared tunnel create phonecloner
```

Edit `deploy/cloudflare/tunnel-config.yml.example` → your tunnel id / hostnames, then:

```bash
cloudflared tunnel route dns phonecloner phone.yourdomain.com
cloudflared tunnel route dns phonecloner api.phone.yourdomain.com
cloudflared tunnel run phonecloner
```

### 4. Android production build

In Android Studio select product flavor **prod** (API URL = `https://api.phone.yourdomain.com/api/v1`), or edit `android/app/build.gradle.kts` `prod` flavor.

### 5. Verify

1. Open `https://phone.yourdomain.com`
2. Login
3. Create migration → generate source code
4. Phone app (prod) pairs using that code

---

## Option B — Cloudflare Workers Builds (frontend via OpenNext)

The Next.js app deploys as Worker **`phone-cloner-web`** using `@opennextjs/cloudflare`.

### Dashboard build settings (monorepo root)

| Setting | Value |
|--------|--------|
| Root directory | `/` (repo root) |
| Install command | `npm ci` |
| Build command | `npm run cf:build` |
| Deploy command | `npm run cf:deploy` |

Do **not** use bare `npx wrangler deploy` or `npm run build` at the monorepo root for this Worker. Root `npm run build` compiles the API too and Wrangler will refuse the workspace root.

Live Worker (after deploy): `https://phone-cloner-web.<your-subdomain>.workers.dev`

### Env vars (Workers → Settings)

```env
NEXT_PUBLIC_API_URL=https://api.phone.yourdomain.com/api/v1
NEXT_PUBLIC_WS_URL=wss://api.phone.yourdomain.com/ws
```

### Local deploy

```bash
npm run cf:deploy
# or
npm run deploy -w phonecloner-frontend
```

### API host

The Express API does **not** run on Workers. Host it on a VPS/Railway/Render and put it behind Cloudflare Tunnel/DNS (Option A), then point the env vars above at that API.

---

## Cloudflare DNS checklist

| Record | Target |
|--------|--------|
| `phone` | Tunnel CNAME or Pages |
| `api` | Tunnel CNAME or Node host |

- Prefer **proxied** (orange cloud) for HTTPS.
- If WebSockets fail on `api`, temporarily set `api` to **DNS only** and terminate TLS on the origin.

## Security checklist

- [ ] Rotate all JWT / encryption secrets from `gen-prod-secrets.mjs`
- [ ] MySQL in production (not SQLite)
- [ ] HTTPS only for Android prod flavor
- [ ] Change seed password immediately after first login
- [ ] Restrict CORS to your frontend origin
