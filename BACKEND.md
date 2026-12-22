# Backend brainstorm — open questions & decisions

Started 2026-12-22 (Alexis). This file tracks product/architecture questions
about where user data lives. Add questions here; move to Decisions when settled.

## The ritual (why the backend is shaped this way)
- Each morning, the user gets an email: today's link to their notebook.
- The link shows every day up to today — and NOTHING of future themes.
  No sneak peeks. Anticipation for tomorrow/next week is part of the product.
- Past pages are read-only forever. Ink on paper can't be erased; that page
  is stuck in your journal. Only today is editable.
- "Notebook so far" = flip through all past submitted pages, one at a time,
  back to January 1.

## How the daily link could work
Option A — Magic link per user (like online notebook sites):
- User signs up with email. We store a user row + a secret token.
- Daily email contains https://daily.example/n/<token> (or a signed,
  expiring link). Opening it = logged in, no password. Calm, Calmly-like.
- Server only ever sends themes/pages with date <= today (user's timezone).
  Future themes never leave the server, so no sneak peeks even in page source.
- Risk: anyone with the link has the notebook. Mitigate: long random token,
  "email me a fresh link" rotates it, optional PIN later.

Option B — Accounts with passwords/passkeys: more friction, breaks the ritual
feel. Probably not v1.

Option C — Local-only (current prototype): pages in browser localStorage.
No email, no sync, lose your phone = lose your journal. Fine for testing,
not the product.

## Where data lives
- Users: id, email, token hash, timezone, created_at.
- Pages: user_id, date, page_json (placed items: supply global IDs,
  x/y/rotation, washi length, strokes, text + pen id), submitted_at.
  One page per user per day — unique(user_id, date), like a primary key.
- Themes/supplies: the dictionary (supplies.js) + day definitions
  (themes.js) become database tables or versioned JSON on the server,
  released by date. Artists add sets without app updates.
- Enforcement: server rejects edits where date != today (user tz);
  server never returns future themes. Client rules are just politeness.

## Open questions
1. Hosting: small server + Postgres? (e.g. Fly.io/Render/Railway + Neon)
   Or serverless functions + hosted DB? Cost at 10 users vs 10,000?
2. Email sending: daily email service (Resend/Postmark/SES), timezone-aware
   send time (7am local?), unsubscribe + "pause" handling.
3. What counts as "submitted"? Autosave today, lock at midnight — or an
   explicit "close today's page" ritual button? (Lock-at-midnight is calmer.)
4. Missed days: blank page in the notebook (current flip design) — keep.
5. New user mid-year: notebook starts their join date, or Jan 1 blanks?
6. Page data format versioning, so old pages still render in 5 years.
7. Export: print/PDF of the year at Dec 31? (Download was removed from the
   daily UI; a year-end printed journal could be the paid keepsake.)
8. Privacy: pages are journals — encryption at rest, no ads, export/delete
   my data, never train on user pages.
9. Monetization guess: free daily ritual; paid = year-end print, artist
   theme packs, gift subscriptions. (Toe-dip first, obviously.)
10. Anti-sneak-peek details: theme names in email subject? No — subject
    stays ritual-simple, e.g. "Today's page is ready."

## Decisions
- 2026-12-22: Past pages read-only; no future theme previews, ever. (Alexis)
- 2026-12-22: Daily email link is the front door. (Alexis)

## Small backend sketch (2026-12-22)
Three pieces, all boring on purpose:
1. **The app server** — one small Node service. Serves the page, checks the
   magic-link token, returns only themes/pages dated <= today, accepts page
   saves only for today (user timezone), locks at midnight.
2. **The database** — Postgres. Tables: users, pages (user_id+date PK,
   page_json), supplies, days (date -> supply id combinations), email_log.
   This is where the data is saved — not on the user's phone, not in email.
3. **The email sender** — a daily job (cron) that asks the DB who gets
   today's link and sends via an email API (Resend/Postmark). Email is just
   the doorbell; the notebook lives in the database.

### Low-cost hosting options (checked Dec 2026)
- **Railway Hobby: $5/mo** including $5 usage — app + Postgres often fit
  inside it for a small, quiet app. Simplest one-bill start.
- **Render: ~$13/mo** — $7 always-on app + $6 Postgres. Free tier spins
  down and free DB expires in 30 days, so not for real journals.
- **Neon Postgres free** (1GB, scales to zero) + a tiny app host — $0 to
  start, usage pricing later (~$19-23/mo always-on).
- **Fly.io** app machines are cheap (~$3.69/mo) but managed Postgres
  starts ~$38/mo. Skip for v1.
- **Email:** Resend free = 3,000/mo (100/day) — enough for ~100 daily
  users; Pro $20/mo for 50,000. Postmark $15/mo for 10,000, best
  deliverability reputation.
- **Domain:** ~$12-15/year. Total realistic v1: **$5-13/month.**

## Decisions (continued)
- 2026-12-22: Pages lock at midnight (user timezone). (Alexis)
- 2026-12-22: Missed days stay blank in the notebook. Whether a missed
  day can be completed later: leaning NO — ink is ink, and a blank page
  honestly says "that day was full of other things." A grace window
  (e.g. finish yesterday until noon) would soften it but weakens the
  ritual/anticipation. Revisit if users grieve blanks. (Garcia's take)
- 2026-12-22: Print/year-end keepsake: revisit later. (Alexis)
- Email provider: undecided; Resend free tier is the toe-dip.

## Built: v1 backend (2026-12-22)
- **SQLite first, zero dependencies.** Node 24 `node:http` + `node:sqlite`
  + built-in fetch. No npm install, no build step. Postgres swap path:
  replace `server/db.js`; SQL is standard, table shapes unchanged.
- Tables as sketched: `users` (email unique, token_hash only — never the
  raw token), `pages` (PK user_id+date, page_json), `email_log`.
- Magic link `/n/<token>` sets a signed httpOnly cookie. The cookie is
  separate from the token, so rotating links (fresh-link endpoint, daily
  email) never logs out a device.
- No-sneak-peek is enforced on static files too: the server serves
  `themes.js`/`supplies.js` filtered to days ≤ today. Future sets never
  reach the browser. (GitHub Pages static mode still shows everything —
  it's the public prototype; the real notebook is the server.)
- Midnight lock + no backfill enforced in `PUT /api/pages/:date` (403s
  with friendly copy). Frontend falls back to localStorage when static.
- Daily email via Resend; dry-run logging when no API key. Subject is
  "Today's page is ready" — no theme name, ever.
- Known v1 limits: page_json is `{v:1, html}` (structured items later);
  days are MM-DD keyed, so next January the December sets filter out
  until days become year-aware; send-hour is first-run-of-day, not 7am.
- Run/deploy: see `server/README.md`. Tests: `node server/test.js`.
