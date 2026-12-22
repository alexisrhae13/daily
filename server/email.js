/*
 * email.js — sending the daily doorbell.
 *
 * Email is only the doorbell; the notebook lives in the database. The
 * message is deliberately plain: subject "Today's page is ready", no
 * theme name, no preview image — anticipation is part of the product,
 * so the inbox gives away nothing.
 *
 * Provider: Resend (free tier 3,000/mo). We call its HTTPS API with the
 * built-in fetch — no SDK, no dependencies. If RESEND_API_KEY is not
 * set, we run in DRY-RUN mode: log the email we would have sent and
 * report { dryRun: true }. That makes local development possible with
 * zero accounts and zero dollars.
 *
 * Env vars:
 *   RESEND_API_KEY  — from resend.com (leave unset for dry-run)
 *   EMAIL_FROM      — sender, e.g. "Daily <page@yourdomain.com>".
 *                     Resend requires a verified domain for custom
 *                     senders; their onboarding@resend.dev works for
 *                     sending to your own address while testing.
 */
export async function sendEmail({ to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[email dry-run] to=${to} subject="${subject}"\n${text}\n---`);
    return { dryRun: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || "Daily <onboarding@resend.dev>",
      to,
      subject,
      text,
    }),
  });
  if (!res.ok) {
    // Surface provider errors loudly in logs; caller decides what to do.
    throw new Error(`Resend API ${res.status}: ${await res.text()}`);
  }
  return { dryRun: false, id: (await res.json()).id };
}

/* The one and only email this product sends. Keep it calm and plain. */
export function dailyEmail(link) {
  return {
    subject: "Today's page is ready",
    text: [
      "Good morning.",
      "",
      "Today's page is on the table, supplies laid out:",
      link,
      "",
      "Yesterday's page is in the notebook, right where you left it.",
      "",
      "— Daily",
    ].join("\n"),
  };
}
