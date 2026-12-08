# Cloudflare deploy pack

| File | Purpose |
|------|---------|
| `.env.production.example` | Backend production env |
| `frontend.env.production.example` | Frontend / Pages env |
| `tunnel-config.yml.example` | `cloudflared` ingress |
| `Caddyfile.example` | Optional origin TLS without Tunnel |
| `wrangler.toml.example` | Optional Pages project stub |

Full steps: [docs/CLOUDFLARE.md](../../docs/CLOUDFLARE.md)

```bash
npm run secrets:prod
```

## Workers Builds (Git)

Set in the Cloudflare dashboard:

- **Build command:** `npm run cf:build`
- **Deploy command:** `npm run cf:deploy`

Not `npm run build` + `npx wrangler deploy` (that fails on this monorepo).
