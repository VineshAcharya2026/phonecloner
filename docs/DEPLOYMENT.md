# Deployment

## Local

```bash
cd backend && npm install && npm run migrate && npm run seed && npm run dev
cd frontend && npm install && npm run dev
```

SQLite is used when `MYSQL_URL` is empty.

## Production with Cloudflare

See **[CLOUDFLARE.md](CLOUDFLARE.md)** for the supported production path:

- Cloudflare Tunnel (recommended) **or**
- Cloudflare Pages (frontend) + Node API host

Templates live in `deploy/cloudflare/`.

Generate secrets:

```bash
node scripts/gen-prod-secrets.mjs
```

## MySQL via Docker

```bash
docker compose up -d db
# set MYSQL_URL=mysql://phonecloner:phonecloner@localhost:3306/phonecloner
cd backend && npm run migrate && npm run seed && npm run build && npm start
```

## Android

- Flavor **dev**: emulator API `http://10.0.2.2:4000/api/v1`
- Flavor **prod**: `https://api.phone.yourdomain.com/api/v1` (edit before release)
