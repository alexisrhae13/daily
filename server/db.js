/*
 * db.js — the database. One SQLite file, zero dependencies.
 *
 * Why SQLite first (and not Postgres yet)? Alexis is the only user for
 * now, pages are tiny JSON blobs, and a single file is the easiest thing
 * in the world to back up (copy the file). Node 24 ships SQLite built in
 * (`node:sqlite`), so there is nothing to install.
 *
 * The swap path to Postgres later: every query in this file is plain,
 * standard SQL with ? placeholders. When we outgrow one file (many users,
 * multiple server instances), we replace this module with a Postgres
 * client and change ? to $1, $2… — the table shapes stay identical.
 *
 * Schema, in DBA terms:
 *   users     — one row per person. email is UNIQUE (natural key-ish),
 *               id is the surrogate primary key everything else points at.
 *               We store only a SHA-256 HASH of the magic-link token,
 *               never the token itself: a leaked database shouldn't hand
 *               out working notebook links, same reason passwords are hashed.
 *   pages     — one row per user per day. PRIMARY KEY (user_id, date)
 *               makes "two pages for Tuesday" impossible at the DB level.
 *               page_json is the placed-items blob from the frontend
 *               (v1: { v: 1, html: "…" }; structured items later).
 *   email_log — one row per daily email sent, so the cron job can ask
 *               "did we already email her today?" and never double-send.
 */
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/* Open (creating if needed) the database file and make sure tables exist.
   Safe to run on every boot: CREATE TABLE IF NOT EXISTS is idempotent. */
export function openDb(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // WAL = write-ahead logging: readers don't block the writer. Boring,
  // standard, good. (No-op for in-memory test databases.)
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      email      TEXT NOT NULL UNIQUE,
      token_hash TEXT NOT NULL,
      timezone   TEXT NOT NULL DEFAULT 'America/New_York',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS pages (
      user_id    INTEGER NOT NULL REFERENCES users(id),
      date       TEXT NOT NULL,             -- 'YYYY-MM-DD', user's timezone
      page_json  TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, date)
    );
    CREATE TABLE IF NOT EXISTS email_log (
      user_id INTEGER NOT NULL REFERENCES users(id),
      date    TEXT NOT NULL,                -- the notebook date emailed about
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, date)
    );
  `);
  return db;
}

/* --- Tiny query helpers, so server.js reads like sentences ------------- */

export function createUser(db, email, tokenHash, timezone) {
  const info = db
    .prepare("INSERT INTO users (email, token_hash, timezone) VALUES (?, ?, ?)")
    .run(email, tokenHash, timezone);
  return getUserById(db, Number(info.lastInsertRowid));
}

export function getUserById(db, id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export function getUserByEmail(db, email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}

export function getUserByTokenHash(db, tokenHash) {
  return db.prepare("SELECT * FROM users WHERE token_hash = ?").get(tokenHash);
}

/* Rotating the token = issuing a fresh magic link. The old link dies
   instantly because its hash no longer matches any row. */
export function rotateToken(db, userId, tokenHash) {
  db.prepare("UPDATE users SET token_hash = ? WHERE id = ?").run(tokenHash, userId);
}

export function listUsers(db) {
  return db.prepare("SELECT * FROM users ORDER BY id").all();
}

/* UPSERT: insert today's page, or replace it if she already saved today.
   The (user_id, date) primary key is the conflict target. */
export function savePage(db, userId, date, pageJson) {
  db.prepare(`
    INSERT INTO pages (user_id, date, page_json, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT (user_id, date)
    DO UPDATE SET page_json = excluded.page_json, updated_at = datetime('now')
  `).run(userId, date, pageJson);
}

/* All of a user's pages up to and including `throughDate` — the notebook
   so far. The date filter is the no-sneak-peek / no-future-pages rule,
   enforced here in SQL, not just in the UI. */
export function listPages(db, userId, throughDate) {
  return db
    .prepare(
      "SELECT date, page_json, updated_at FROM pages WHERE user_id = ? AND date <= ? ORDER BY date"
    )
    .all(userId, throughDate);
}

export function alreadyEmailed(db, userId, date) {
  return Boolean(
    db.prepare("SELECT 1 FROM email_log WHERE user_id = ? AND date = ?").get(userId, date)
  );
}

export function logEmail(db, userId, date) {
  db.prepare("INSERT OR IGNORE INTO email_log (user_id, date) VALUES (?, ?)").run(userId, date);
}
