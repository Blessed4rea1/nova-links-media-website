# Nova Links Media — website

Official website for **Nova Links Media LTD** · [novalinksmedia.com](https://novalinksmedia.com) · partnerships@novalinksmedia.com

Static site + serverless backend on **Cloudflare Pages**, with sign-ups stored in a **Cloudflare D1** (SQLite) database. No servers to manage, and it fits comfortably in Cloudflare's free tier.

## What's included

| Path | What it is |
|---|---|
| `public/index.html` | Main site: hero, services, process, brands/creators, sign-up forms, FAQ |
| `public/admin.html` | Password-protected dashboard to view, search, update and export sign-ups |
| `public/privacy.html` | Privacy policy template (UK GDPR) — have it reviewed |
| `public/css`, `public/js`, `public/assets` | Styles, front-end script, logo |
| `functions/api/creators.js` | `POST /api/creators` — creator sign-up (re-signing with the same email updates details) |
| `functions/api/brands.js` | `POST /api/brands` — brand enquiry |
| `functions/api/admin/*` | Admin API (list / search / CSV export / update status & notes / delete) |
| `lib/utils.js` | Validation, anti-spam (honeypot, timing, rate limit) and optional email alerts |
| `schema.sql` | Database tables |
| `wrangler.toml` | Cloudflare config |

## One-time setup (about 10 minutes)

You need [Node.js](https://nodejs.org) installed. In this folder run:

```bash
# 1. Log in to Cloudflare
npx wrangler login

# 2. Create the database — copy the database_id it prints into wrangler.toml
npx wrangler d1 create nova-links-db

# 3. Create the tables
npx wrangler d1 execute nova-links-db --remote --file=./schema.sql
```

Then commit and push to GitHub.

### Connect the database to your Pages project

In the Cloudflare dashboard → **Workers & Pages** → your project → **Settings**:

1. **Build settings** — Framework preset: *None*, Build command: *(empty)*, Build output directory: `public`.
2. **Bindings → Add → D1 database** — Variable name `DB`, database `nova-links-db`. Add it for **Production** (and Preview if you use it).
3. **Variables and Secrets → Add** — `ADMIN_PASSWORD`, type **Secret**, a long password (12+ characters). This is what you type on `/admin`.
4. Redeploy (Deployments → ⋯ → Retry deployment), or just push a new commit.

> If `wrangler.toml` contains a valid `database_id`, Cloudflare picks up the binding from the file automatically; the dashboard step is the fallback.

Visit **https://novalinksmedia.com/admin** and sign in.

### Recommended: lock the admin page with Cloudflare Access (free)

Zero Trust → Access → Applications → *Self-hosted* → domain `novalinksmedia.com`, paths `/admin*` and `/api/admin/*` → policy *Allow: emails = your email*. Cloudflare will then email you a code before the admin page even loads — a second lock on top of the password.

## Optional: email alert on every sign-up

1. Create a free account at [resend.com](https://resend.com) and verify `novalinksmedia.com`.
2. Add secret `RESEND_API_KEY` in Cloudflare (Variables and Secrets).
3. `NOTIFY_EMAIL` is already set to partnerships@novalinksmedia.com in `wrangler.toml`.

## Run locally

```bash
npx wrangler d1 execute nova-links-db --local --file=./schema.sql
echo "ADMIN_PASSWORD=choose-a-local-password" > .dev.vars
npx wrangler pages dev
# → http://localhost:8788  and  http://localhost:8788/admin
```

## Your data

- Download everything any time: Admin → **Export CSV** (opens in Excel / Google Sheets).
- If someone asks you to delete their data, find them in Admin and press **Delete record**.
- Backups: `npx wrangler d1 export nova-links-db --remote --output=backup.sql`.
