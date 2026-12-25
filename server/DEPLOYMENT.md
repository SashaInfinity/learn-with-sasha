# Learn With Sasha — Deployment Notes

This documents the infrastructure touched when deploying the backend.
These files live **outside** this git repo (on the host / aaPanel), so this
file is the record of what was changed and where.

## Running pieces

| Piece | Location / command |
|---|---|
| Frontend (static SPA) | `/www/wwwroot/learn-with-sasha/dist` (built by `npm run build` in repo root) |
| Backend (Node/Express) | `/www/wwwroot/learn-with-sasha/server`, PM2 app `learn-with-sasha`, port `:3002` |
| Database | shared `tutor_lms` Postgres (sasha_lms docker stack), tables prefixed `learn_` |
| Public URL | `https://learn.sashainfinity.com` |

## Backend lifecycle (PM2)

```bash
cd /www/wwwroot/learn-with-sasha/server
pm2 start ecosystem.config.cjs     # first start
pm2 restart learn-with-sasha       # after code change
pm2 logs learn-with-sasha          # tail logs
pm2 save                           # persist process list (auto-restarts on reboot)
```

PM2 is launched at boot via the `pm2-root` systemd service (already enabled).

## Infra changes made on this host (OUTSIDE this repo)

1. **Postgres port published** — `sasha_lms/sasha_lms/sasha_lms/docker-compose.yml`,
   `postgres` service now has `ports: ["127.0.0.1:5432:5432"]` so the standalone
   backend can reach the DB. Bound to localhost only (not internet-exposed).
   Applied via `docker compose up -d postgres`.

2. **nginx vhost** — `/www/server/panel/vhost/nginx/learn.sashainfinity.com.conf`,
   symlinked into `/etc/nginx/sites-enabled/learn.sashainfinity.com`.
   Terminates TLS with the existing `learn.sashainfinity.com` Let's Encrypt
   cert, serves `dist/` statically, and reverse-proxies `/auth/` and `/api/`
   to `127.0.0.1:3002`. Reload with `nginx -s reload` after edits.

3. **PENDING nginx additions** (2026-10-10 QA audit): HSTS header, `no-cache`
   for `index.html` (Cloudflare edge was caching deploys up to 4h), and real
   404s for unknown paths. Ready-to-merge blocks in `deploy/nginx-additions.conf`
   at the repo root — apply to the vhost above and reload.

## Shipped with the 2026-10-10 audit (inside this repo)

- `public/robots.txt` + `public/sitemap.xml` — real files now served (fixes
  crawlers reading the SPA shell as robots.txt).
- CSP `<meta>` in `index.html` — allows self, Google Fonts, and the
  Cloudflare Insights beacon (`static.cloudflareinsights.com`).
- `GET /auth/me` answers anonymous/expired callers `200 {user: null}`
  (was 401 — every first visit logged a console error).
- Login rate limiting keyed by IP+email (20/15min) with a per-IP backstop
  (100/15min) — shared-NAT users no longer lock each other out.

## Required secrets (gitignored `server/.env`)

- `DATABASE_URL` — postgres connection to `tutor_lms`
- `AUTH_BACKEND_URL` — the FastAPI backend (`http://127.0.0.1:8000/api/v1`)
- `GEMINI_API_KEY` — **must be a valid, rotated key**. The old leaked key

- `GEMINI_IMAGE_MODEL` *(optional)* — image model for lesson concept illustrations.
  Defaults to `gemini-2.0-flash-preview-image-generation`; set to an `imagen-*`
  model if that is what the key has access to. When unset/unsupported, lesson
  generation simply omits images (the SVG diagram fallback still illustrates).
- `IMAGE_STORE_DIR` *(optional)* — where generated illustrations are cached
  (defaults to `server/images/`, served via `GET /api/images/:file`).
  (`AIzaSy…NO2U`) is now revoked/invalid and returns `API_KEY_INVALID`.

## Database migrations

```bash
cd /www/wwwroot/learn-with-sasha/server
npm run migrate    # idempotent; safe to re-run
```

Creates `learn_preferences`, `learn_lessons`, `learn_chat_history` (all FK →
`users.id`) if they don't exist.
