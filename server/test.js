/*
 * test.js — end-to-end checks against a throwaway database.
 *   node server/test.js
 * Boots the real server on an ephemeral port, then plays the whole
 * ritual: sign up, open the magic link, fetch today, save a page,
 * try (and fail) to edit yesterday and tomorrow, list pages, rotate
 * the link. Exits non-zero if anything is off.
 */
import assert from "node:assert";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, todayIn } from "./server.js";
import { DAYS } from "../src/themes.js";

delete process.env.RESEND_API_KEY; // dry-run email: signup returns the link
const dbPath = join(mkdtempSync(join(tmpdir(), "daily-test-")), "test.db");
const server = createServer({ dbPath });
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const tz = "America/New_York";
const today = todayIn(tz);
const shift = (iso, days) => {
  const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
let passed = 0;
const check = (name, fn) => { fn(); console.log(`  ok — ${name}`); passed++; };

try {
  /* Signup returns a magic link in dev mode. */
  const signup = await (await fetch(`${base}/api/signup`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "lexi@example.com", timezone: tz }),
  })).json();
  check("signup returns a magic link (dev mode)", () =>
    assert.match(signup.link, /\/n\/[A-Za-z0-9_-]+$/));
  const linkPath = new URL(signup.link).pathname;

  /* No cookie, no API. */
  const anon = await fetch(`${base}/api/today`);
  check("API rejects signed-out requests", () => assert.equal(anon.status, 401));

  /* Opening the link sets the cookie and redirects to the app. */
  const landing = await fetch(base + linkPath, { redirect: "manual" });
  const cookie = landing.headers.get("set-cookie")?.split(";")[0];
  check("magic link sets an httpOnly cookie", () => {
    assert.equal(landing.status, 302);
    assert.match(landing.headers.get("set-cookie"), /HttpOnly/);
    assert.ok(cookie);
  });
  const auth = { Cookie: cookie, "Content-Type": "application/json" };

  /* Today: exactly one day, and no future theme anywhere in it. */
  const todayRes = await (await fetch(`${base}/api/today`, { headers: auth })).json();
  check("/api/today returns today in the user's timezone", () =>
    assert.equal(todayRes.date, today));
  const future = Object.entries(DAYS).filter(([k]) => k > today.slice(5));
  check("no future theme leaks in /api/today", () => {
    const blob = JSON.stringify(todayRes);
    for (const [, day] of future) {
      assert.ok(!blob.includes(day.prompt), `leaked prompt: ${day.prompt}`);
      assert.ok(!blob.includes(day.name), `leaked name: ${day.name}`);
    }
  });

  /* The served themes.js module is filtered the same way. */
  const themesJs = await (await fetch(`${base}/src/themes.js`, { headers: auth })).text();
  check("served themes.js contains no future days", () => {
    for (const [, day] of future) assert.ok(!themesJs.includes(day.prompt));
  });

  /* Saving today works; yesterday and tomorrow are refused. */
  const save = await fetch(`${base}/api/pages/${today}`, {
    method: "PUT", headers: auth,
    body: JSON.stringify({ page: { v: 1, html: "<div>today's page</div>" } }),
  });
  check("saving today's page succeeds", () => assert.equal(save.status, 200));

  for (const [label, date] of [["past (midnight lock / no backfill)", shift(today, -1)],
                               ["future", shift(today, 1)]]) {
    const res = await fetch(`${base}/api/pages/${date}`, {
      method: "PUT", headers: auth, body: JSON.stringify({ page: { v: 1, html: "x" } }),
    });
    const body = await res.json();
    check(`saving a ${label} page is rejected with a friendly 403`, () => {
      assert.equal(res.status, 403);
      assert.ok(body.error.length > 10);
    });
  }

  /* Pages list: today's page is there, nothing from the future. */
  const pages = await (await fetch(`${base}/api/pages`, { headers: auth })).json();
  check("/api/pages lists the saved page", () => {
    assert.equal(pages.pages.length, 1);
    assert.equal(pages.pages[0].date, today);
    assert.equal(pages.pages[0].page.html, "<div>today's page</div>");
  });

  /* Fresh link rotates: old token dies, cookie session survives. */
  const fresh = await (await fetch(`${base}/api/fresh-link`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "lexi@example.com" }),
  })).json();
  const oldLink = await fetch(base + linkPath, { redirect: "manual" });
  const stillIn = await fetch(`${base}/api/today`, { headers: auth });
  check("fresh link kills the old token, session cookie still works", () => {
    assert.notEqual(new URL(fresh.link).pathname, linkPath);
    assert.equal(oldLink.status, 401);
    assert.equal(stillIn.status, 200);
  });

  console.log(`\nAll ${passed} checks passed. The ritual holds.`);
} finally {
  server.close();
}
