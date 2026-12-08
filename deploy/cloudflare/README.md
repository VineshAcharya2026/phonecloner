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
