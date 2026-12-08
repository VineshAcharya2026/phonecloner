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

## Option B — Cloudflare Pages (frontend) + Node API host

1. Deploy **backend** to a Node host (Railway, Render, Fly.io, VPS).
2. Set API public URL `https://api.phone.yourdomain.com` (Cloudflare DNS A/CNAME to that host).
3. In Cloudflare Pages:
   - Root directory: `frontend`
   - Build command: `npm ci && npm run build`
   - Output / start: use Pages with Next.js SSR support **or** run `next start` on a Node host and put Pages only if you convert to a compatible adapter.
4. Pages env vars from `deploy/cloudflare/frontend.env.production.example`.
5. Ensure API CORS includes `https://phone.yourdomain.com`.

> Full Next 15 App Router on Pages often needs OpenNext Cloudflare. If that is unavailable on your account, keep the frontend on the Tunnel/Node host and only use Cloudflare for DNS/SSL/proxy.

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
