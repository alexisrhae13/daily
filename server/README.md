# Daily backend — run it, deploy it

Zero dependencies. Node 24 only (it ships SQLite and fetch built in).
Nothing to `npm install`, no build step.

## Run locally (2 commands)

```sh
node server/test.js     # optional but satisfying: 11 checks, all green
node server/server.js   # -> http://localhost:3000
```

Then sign yourself up (dev mode returns your magic link right in the
response, since no email is configured yet):

```sh
curl -X POST localhost:3000/api/signup \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","timezone":"America/New_York"}'
```

Open the returned `/n/<token>` link in your browser — you're in, cookie
set, and your page now saves to the database instead of localStorage.
The database file appears at `server/data/daily.db` (git-ignored;
back it up by copying the file).

Daily email job, dry-run by default:

```sh
node server/send-daily.js   # logs who would get mail; changes nothing
```

## Environment variables

| Var | Default | What |
|---|---|---|
| `PORT` | `3000` | Port to listen on (Railway sets this) |
| `DATABASE_PATH` | `server/data/daily.db` | SQLite file location |
| `BASE_URL` | request host | Public address for emailed links |
| `SESSION_SECRET` | dev placeholder | **Set a long random value in production** — signs login cookies |
| `RESEND_API_KEY` | unset = dry-run | From resend.com; enables real email |
| `EMAIL_FROM` | `Daily <onboarding@resend.dev>` | Sender; custom domain needs Resend domain verification |

## How the rules are enforced

- **No sneak peeks:** `/api/today` returns only today's day + supplies,
  and the server serves `src/themes.js` / `src/supplies.js` *filtered*
  to days ≤ today. Future themes never reach the browser.
- **Midnight lock:** `PUT /api/pages/:date` succeeds only when `:date`
  is today in the user's timezone. Past = 403 "ink is ink"; future =
  403 "not on the table yet". Missed days stay blank; no backfill.
- **Magic link:** 32 random bytes, stored only as a SHA-256 hash.
  Fresh link / daily email rotates it; old links die instantly.
  The login cookie is a separate signed value, so rotation doesn't
  log out your phone.

## Deploy on Railway (Hobby, $5/mo incl. $5 usage)

1. Create a Railway account, **New Project → Deploy from GitHub repo**,
   pick `alexisrhae13/daily`.
2. Settings → **Start command:** `node server/server.js`
   (Railway provides `PORT` automatically; Node 24 is detected, or set
   `NIXPACKS_NODE_VERSION=24` if it picks an older one.)
3. Add a **Volume** mounted at `/data` and set
   `DATABASE_PATH=/data/daily.db` — without a volume the SQLite file
   resets on every deploy. This is the one step not to skip.
4. Variables: `SESSION_SECRET=<long random>`,
   `BASE_URL=https://<your-app>.up.railway.app` (or your domain).
5. Email: create a Resend account, verify your domain, set
   `RESEND_API_KEY` and `EMAIL_FROM`. Until then, dry-run mode.
6. Daily email: add a Railway **Cron** service (same repo) running
   `node server/send-daily.js` hourly — `email_log` prevents
   double-sends, and hourly lets each timezone get its morning.
   It needs the same volume + variables as the web service.
7. Optional: attach a custom domain (~$12–15/yr) in Railway settings.

## Later, when we outgrow this

- **Postgres:** swap `server/db.js` for a Postgres client; the SQL is
  standard, tables keep their shape (`?` placeholders become `$1…`).
  Needed when there are many users or >1 server instance — SQLite is
  one file on one disk.
- Structured `page_json` (items with supply ids + positions) instead of
  v1's HTML blob, for the year-end print keepsake.
- Per-timezone 7am send hour; unsubscribe/pause; export/delete my data.
