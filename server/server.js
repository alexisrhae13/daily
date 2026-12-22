/*
 * server.js — the smallest real backend. Node 24, zero dependencies:
 * node:http for the web server, node:sqlite for the database (db.js),
 * fetch for email (email.js). Nothing to npm install, ever.
 *
 * The three product rules, enforced HERE on the server (client rules
 * are just politeness — anyone can view page source):
 *   1. NO SNEAK PEEKS. Future themes never leave this process. The API
 *      returns only today's day, and even the static themes.js /
 *      supplies.js modules are served FILTERED to days <= today.
 *   2. INK IS INK. A page can be saved only when its date is today in
 *      the user's timezone. At midnight it locks, forever. Missed days
 *      stay blank — no backfill endpoint exists.
 *   3. THE LINK IS THE KEY. No passwords. A long random token in the
 *      emailed link (/n/<token>) logs you in and sets a cookie.
 *
 * Routes:
 *   POST /api/signup        {email, timezone} -> create user, email link
 *   POST /api/fresh-link    {email}           -> rotate token, email link
 *   GET  /n/<token>                            -> set cookie, serve app
 *   GET  /api/today         (cookie)          -> today's day + supplies
 *   GET  /api/pages         (cookie)          -> saved pages up to today
 *   PUT  /api/pages/:date   (cookie)          -> save, today only
 *   GET  / , /index.html, /src/*               -> the static frontend
 *
 * Env vars: PORT (default 3000), DATABASE_PATH (default server/data/daily.db),
 * BASE_URL (for emailed links), SESSION_SECRET (signs login cookies —
 * set a long random value in production), plus email.js's vars.
 */
import { createServer as httpCreateServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import {
  openDb, createUser, getUserByEmail, getUserById, getUserByTokenHash,
  rotateToken, savePage, listPages,
} from "./db.js";
import { sendEmail, dailyEmail } from "./email.js";
/* The dictionary and the days — same files the frontend uses. The server
   imports them so it can filter what the browser is allowed to see. */
import { DAYS } from "../src/themes.js";
import { SUPPLIES } from "../src/supplies.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SESSION_SECRET = process.env.SESSION_SECRET || "dev-only-secret-change-me";
const BASE_URL = (process.env.BASE_URL || "").replace(/\/$/, "");

/* ---------- Dates & timezones ------------------------------------------
   "Today" is a timezone question: midnight in Danville is not midnight
   in Denver. Intl with an IANA timezone gives us the user's calendar
   date; en-CA formats it as YYYY-MM-DD, which sorts correctly as text
   (handy for SQL date comparisons). */
export function todayIn(timezone, now = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(now);
  } catch {
    return todayIn("America/New_York", now); // unknown tz: fall back, don't crash
  }
}
const mmdd = (isoDate) => isoDate.slice(5); // '2026-12-22' -> '12-22'

/* The day definition for a date: exact MM-DD match, else the nearest
   defined day on or before it (an undefined Tuesday still gets
   supplies). NEVER a future day — that is rule 1. */
export function dayForIsoDate(isoDate) {
  const key = mmdd(isoDate);
  if (DAYS[key]) return { key, ...DAYS[key] };
  const earlier = Object.keys(DAYS).filter((k) => k <= key).sort();
  const fallback = earlier[earlier.length - 1];
  if (!fallback) return null; // before the first defined day of the year
  return { key: fallback, ...DAYS[fallback] };
}

/* Days the browser may know about: only those dated today or earlier.
   Supplies likewise: only ids referenced by those days, so tomorrow's
   sticker art isn't sitting in the page source tonight. */
function visibleDays(isoDate) {
  const key = mmdd(isoDate);
  return Object.fromEntries(Object.entries(DAYS).filter(([k]) => k <= key));
}
/* Every supply id a day references, however it's grouped: washi,
   pens, tools (eraser), and stickers — flat list or 2–3 sheets. */
function daySupplyIds(day) {
  return [
    ...(day.washi ?? []), ...(day.pens ?? []), ...(day.tools ?? []),
    ...(day.stickers ?? []), ...(day.stickerSheets ?? []).flat(),
  ];
}
function visibleSupplies(isoDate) {
  const ids = new Set();
  for (const day of Object.values(visibleDays(isoDate)))
    daySupplyIds(day).forEach((id) => ids.add(id));
  return Object.fromEntries([...ids].filter((id) => SUPPLIES[id]).map((id) => [id, SUPPLIES[id]]));
}

/* ---------- Tokens & cookie sessions ------------------------------------
   Magic-link token: 32 random bytes, shown to the user once (in the
   email), stored only as a SHA-256 hash. Rotating = fresh link, old
   link dead. The login cookie is separate: a signed "userId.expiry"
   value (HMAC), so rotating the link doesn't log out her phone. */
export const hashToken = (token) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

function signSession(userId) {
  const expiry = Date.now() + 365 * 24 * 60 * 60 * 1000; // a year of mornings
  const payload = `${userId}.${expiry}`;
  const sig = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function readSession(cookieHeader) {
  const match = /(?:^|;\s*)session=([^;]+)/.exec(cookieHeader || "");
  if (!match) return null;
  const [userId, expiry, sig] = decodeURIComponent(match[1]).split(".");
  if (!userId || !expiry || !sig || Number(expiry) < Date.now()) return null;
  const expected = createHmac("sha256", SESSION_SECRET)
    .update(`${userId}.${expiry}`).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return Number(userId);
}

/* ---------- Small HTTP helpers ------------------------------------------ */
function json(res, status, obj, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(obj));
}
async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error("body too large"); // a page is small
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".md": "text/plain; charset=utf-8",
};

/* ---------- The server --------------------------------------------------- */
export function createServer({ dbPath } = {}) {
  const db = openDb(
    dbPath || process.env.DATABASE_PATH || join(ROOT, "server", "data", "daily.db")
  );

  const linkFor = (req, token) =>
    `${BASE_URL || `http://${req.headers.host}`}/n/${token}`;

  /* Issue a fresh token for a user and email the link. In dry-run/dev
     mode (no RESEND_API_KEY) we also RETURN the link so Alexis can test
     locally without an email account; with real email configured the
     link only ever travels by inbox, never in an API response. */
  async function issueLink(req, user) {
    const token = newToken();
    rotateToken(db, user.id, hashToken(token));
    const link = linkFor(req, token);
    const { dryRun } = await sendEmail({ to: user.email, ...dailyEmail(link) });
    return dryRun ? link : null;
  }

  function currentUser(req) {
    const id = readSession(req.headers.cookie);
    return id ? getUserById(db, id) : null;
  }

  async function handle(req, res) {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;

    /* --- Signup: create the user row, email the magic link. If the
       email already exists, treat it as "email me a fresh link" —
       same calm response either way, so the endpoint doesn't reveal
       who has an account. --- */
    if (req.method === "POST" && (path === "/api/signup" || path === "/api/fresh-link")) {
      const { email, timezone } = await readJsonBody(req);
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        return json(res, 400, { error: "That email doesn't look quite right." });
      let user = getUserByEmail(db, email.toLowerCase());
      if (!user && path === "/api/signup")
        user = createUser(db, email.toLowerCase(), hashToken(newToken()),
          timezone || "America/New_York");
      if (!user) // fresh-link for unknown email: pretend it worked
        return json(res, 200, { ok: true, message: "If that email has a notebook, a fresh link is on its way." });
      const devLink = await issueLink(req, user);
      return json(res, 200, {
        ok: true,
        message: "Your notebook link is on its way to your inbox.",
        ...(devLink ? { link: devLink, note: "Dev mode (no email configured): here is your link." } : {}),
      });
    }

    /* --- Magic link landing: token -> cookie -> the app. --- */
    if (req.method === "GET" && path.startsWith("/n/")) {
      const user = getUserByTokenHash(db, hashToken(path.slice(3)));
      if (!user)
        return json(res, 401, { error: "That link has expired. Ask for a fresh one and we'll email it right over." });
      const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
      res.writeHead(302, {
        Location: "/",
        "Set-Cookie": `session=${encodeURIComponent(signSession(user.id))}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${365 * 24 * 60 * 60}${secure}`,
      });
      return res.end();
    }

    /* --- Authenticated API --- */
    if (path.startsWith("/api/")) {
      const user = currentUser(req);
      if (!user) return json(res, 401, { error: "Open your notebook from the link in your email." });
      const today = todayIn(user.timezone);

      if (req.method === "GET" && path === "/api/today") {
        const day = dayForIsoDate(today);
        if (!day) return json(res, 404, { error: "No page is set for today yet." });
        const supplies = {};
        for (const id of daySupplyIds(day))
          if (SUPPLIES[id]) supplies[id] = SUPPLIES[id];
        // Only today's day, only today's supplies. Nothing future exists here.
        return json(res, 200, { date: today, timezone: user.timezone, day, supplies });
      }

      if (req.method === "GET" && path === "/api/pages") {
        const pages = listPages(db, user.id, today).map((row) => ({
          date: row.date, page: JSON.parse(row.page_json), updated_at: row.updated_at,
        }));
        return json(res, 200, { today, pages });
      }

      const saveMatch = /^\/api\/pages\/(\d{4}-\d{2}-\d{2})$/.exec(path);
      if (req.method === "PUT" && saveMatch) {
        const date = saveMatch[1];
        if (date !== today) // midnight lock + no backfill + no future pages
          return json(res, 403, {
            error: date < today
              ? "That page is already in the notebook — ink is ink, and it stays just as you left it."
              : "That page isn't on the table yet. It'll be waiting for you in the morning.",
          });
        const body = await readJsonBody(req);
        const page = body.page ?? body;
        savePage(db, user.id, date, JSON.stringify(page));
        return json(res, 200, { ok: true, date });
      }

      return json(res, 404, { error: "Not found." });
    }

    /* --- Filtered frontend modules (rule 1, applied to static files).
       The browser gets themes/supplies only up to today in the signed-in
       user's timezone (or Eastern for a signed-out peek at the shell). --- */
    if (req.method === "GET" && (path === "/src/themes.js" || path === "/src/supplies.js")) {
      const user = currentUser(req);
      const today = todayIn(user?.timezone || "America/New_York");
      const body = path.endsWith("themes.js")
        ? `/* Served filtered by server.js: days after today do not exist yet. */
           export const DAYS = ${JSON.stringify(visibleDays(today))};
           export function dayForDate(date) {
             const key = String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
             if (DAYS[key]) return { key, ...DAYS[key] };
             const earlier = Object.keys(DAYS).filter(k => k <= key).sort();
             const fb = earlier[earlier.length-1];
             return fb ? { key: fb, ...DAYS[fb] }
                       : { key, name: "", prompt: "", washi: [], pens: [], tools: [], stickers: [] };
           }`
        : `/* Served filtered by server.js: only supplies for days up to today. */
           export const SUPPLIES = ${JSON.stringify(visibleSupplies(today))};
           export function supplyById(id) { return SUPPLIES[id]; }`;
      res.writeHead(200, { "Content-Type": MIME[".js"], "Cache-Control": "no-store" });
      return res.end(body);
    }

    /* --- Static frontend: index.html + src/* (+ assets). Path is
       normalized and confined to the repo root — no ../ escapes, and
       the server folder (database!) is never served. --- */
    if (req.method === "GET") {
      const rel = path === "/" ? "index.html" : normalize(path).replace(/^\/+/, "");
      if (rel.startsWith("server") || rel.includes(".."))
        return json(res, 404, { error: "Not found." });
      try {
        const file = await readFile(join(ROOT, rel));
        res.writeHead(200, { "Content-Type": MIME[extname(rel)] || "application/octet-stream" });
        return res.end(file);
      } catch {
        return json(res, 404, { error: "Not found." });
      }
    }

    return json(res, 405, { error: "Method not allowed." });
  }

  const server = httpCreateServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) json(res, 500, { error: "Something wobbled. Try again in a moment." });
    });
  });
  server.db = db; // exposed for send-daily.js and tests
  return server;
}

/* Run directly: `node server/server.js` */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () =>
    console.log(`Daily is on the table at http://localhost:${port}`));
}
