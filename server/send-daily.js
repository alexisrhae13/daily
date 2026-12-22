/*
 * send-daily.js — the morning doorbell, run by cron once a day.
 *
 *   node server/send-daily.js
 *
 * For each user: if we haven't emailed them about *their* today yet
 * (email_log is the guard against double-sends), rotate their magic
 * link and email the fresh one. Rotating daily means yesterday's link
 * stops working — the inbox always holds the current key, and a
 * forwarded old email is useless. Signed-in devices stay signed in
 * (the cookie session is separate; see server.js).
 *
 * Without RESEND_API_KEY this is a dry run: it logs who would get mail
 * and changes NOTHING (no rotation, no email_log rows), so running it
 * locally is always safe. Set BASE_URL to the public address so links
 * point at the real site, e.g. BASE_URL=https://daily.example.com.
 *
 * Scheduling: Railway cron / any crontab, once an hour is fine — the
 * email_log guard makes repeat runs no-ops, and hourly lets each
 * timezone get its 7am. (v1 simplification: we send on the first run
 * of the user's day; refine send-hour per timezone later.)
 */
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, listUsers, rotateToken, alreadyEmailed, logEmail } from "./db.js";
import { sendEmail, dailyEmail } from "./email.js";
import { hashToken, newToken, todayIn } from "./server.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

export async function sendDaily({ db, baseUrl, now = new Date() }) {
  const dryRun = !process.env.RESEND_API_KEY;
  let sent = 0, skipped = 0;
  for (const user of listUsers(db)) {
    const today = todayIn(user.timezone, now);
    if (alreadyEmailed(db, user.id, today)) { skipped++; continue; }
    if (dryRun) {
      console.log(`[dry-run] would email ${user.email} their ${today} link: ${baseUrl}/n/<fresh-token>`);
      skipped++;
      continue;
    }
    const token = newToken();
    rotateToken(db, user.id, hashToken(token));
    await sendEmail({ to: user.email, ...dailyEmail(`${baseUrl}/n/${token}`) });
    logEmail(db, user.id, today);
    sent++;
    console.log(`emailed ${user.email} (${today})`);
  }
  return { sent, skipped, dryRun };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = openDb(process.env.DATABASE_PATH || join(ROOT, "server", "data", "daily.db"));
  const baseUrl = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  const result = await sendDaily({ db, baseUrl });
  console.log(`done: ${result.sent} sent, ${result.skipped} skipped${result.dryRun ? " (dry run — set RESEND_API_KEY to really send)" : ""}`);
}
