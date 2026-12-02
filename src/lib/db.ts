import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join(process.cwd(), 'data');
fs.mkdirSync(dir, { recursive: true });

export const db = new DatabaseSync(path.join(dir, 'app.sqlite'));

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    username_key TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (follower_id, followee_id),
    CHECK (follower_id != followee_id)
  );
  CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows(followee_id);
  CREATE TABLE IF NOT EXISTS app_flags (
    key TEXT PRIMARY KEY
  );
`);

for (const statement of [
  'ALTER TABLE users ADD COLUMN avatar TEXT',
  'ALTER TABLE users ADD COLUMN display_name TEXT',
  'ALTER TABLE users ADD COLUMN display_key TEXT',
  'ALTER TABLE users ADD COLUMN name_no INTEGER',
  'ALTER TABLE users ADD COLUMN bio TEXT',
  'ALTER TABLE users ADD COLUMN security_question TEXT',
  'ALTER TABLE users ADD COLUMN security_answer_hash TEXT',
]) {
  try {
    db.exec(statement);
  } catch {
    // Column already exists.
  }
}

const pendingProfiles = db
  .prepare(
    `SELECT id, username, display_name AS displayName
     FROM users
     WHERE display_name IS NULL OR display_name = '' OR name_no IS NULL
     ORDER BY id`,
  )
  .all() as { id: number; username: string; displayName: string | null }[];

const nextNo = db.prepare('SELECT COALESCE(MAX(name_no), 0) AS n FROM users WHERE display_key = ? AND id != ?');
const fillProfile = db.prepare('UPDATE users SET display_name = ?, display_key = ?, name_no = ? WHERE id = ?');
for (const user of pendingProfiles) {
  const display = (user.displayName || user.username).trim();
  const key = display.toLocaleLowerCase();
  const row = nextNo.get(key, user.id) as { n: number };
  fillProfile.run(display, key, Number(row.n) + 1, user.id);
}
