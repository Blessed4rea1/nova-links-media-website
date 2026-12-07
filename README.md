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
| `wrangler.toml.example` | Config for local development only |

## One-time setup (about 10 minutes, all in the Cloudflare dashboard)

1. **Create the database** — Cloudflare dashboard → **Storage & Databases → D1 SQL Database → Create**. Name it `nova-links-db`.
2. **Create the tables** — open the new database → **Console** tab → paste the whole contents of `schema.sql` → **Execute**.
3. **Connect it to the website** — **Workers & Pages** → your site's project → **Settings → Bindings → Add → D1 database**. Variable name: `DB` · Database: `nova-links-db`. (Add it for Production, and for Preview if you want preview links to work too.)
4. **Set your admin password** — same Settings page → **Variables and Secrets → Add** → type **Secret**, name `ADMIN_PASSWORD`, value: a long password (12+ characters). This is what you type at `/admin`.
5. **Check build settings** — Settings → Build: Framework preset *None*, build command *empty*, build output directory `public`.
6. **Redeploy** — Deployments → latest → ⋯ → **Retry deployment** (bindings only apply to new deployments).

Then visit **https://novalinksmedia.com/admin** and sign in.

> Why no `wrangler.toml`? If that file is in the repo, Cloudflare ignores the dashboard settings above. `wrangler.toml.example` is only for running the site on your own computer.

### Recommended: lock the admin page with Cloudflare Access (free)

Zero Trust → Access → Applications → *Self-hosted* → domain `novalinksmedia.com`, paths `/admin*` and `/api/admin/*` → policy *Allow: emails = your email*. Cloudflare will then email you a code before the admin page even loads — a second lock on top of the password.

## Optional: email alert on every sign-up

1. Create a free account at [resend.com](https://resend.com) and verify `novalinksmedia.com`.
2. Add secret `RESEND_API_KEY` in Cloudflare (Variables and Secrets).
3. Add a plain variable `NOTIFY_EMAIL` = `partnerships@novalinksmedia.com`.

## Run locally

```bash
cp wrangler.toml.example wrangler.toml   # local only — don't commit it
npx wrangler d1 execute nova-links-db --local --file=./schema.sql
echo "ADMIN_PASSWORD=choose-a-local-password" > .dev.vars
npx wrangler pages dev
# → http://localhost:8788  and  http://localhost:8788/admin
```

## Security built in

- **Admin login:** the password is checked once at `/api/auth/login` and exchanged for a signed session token that expires after 8 hours. The password itself is never stored in the browser. Changing `ADMIN_PASSWORD` signs everyone out.
- **Brute-force lockout:** 5 wrong passwords from the same connection locks admin sign-in for 15 minutes.
- **Cross-site protection:** forms and admin changes only accept requests from this website.
- **Spam protection:** hidden honeypot field, timing check and 5 submissions per 10 minutes per visitor.
- **Browser security headers:** Content-Security-Policy, HSTS, X-Frame-Options, COOP/CORP, Referrer-Policy, Permissions-Policy (see `public/_headers`).
- **Privacy:** visitor IP addresses are only stored as a salted one-way hash. Optional: set an `IP_SALT` secret and a `SESSION_SECRET` secret for extra strength.
- `/.well-known/security.txt` tells researchers how to report a problem.

## Your data

- Download everything any time: Admin → **Export CSV** (opens in Excel / Google Sheets).
- If someone asks you to delete their data, find them in Admin and press **Delete record**.
- Backups: `npx wrangler d1 export nova-links-db --remote --output=backup.sql`.
