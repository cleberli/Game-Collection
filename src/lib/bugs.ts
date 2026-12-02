import { db } from './db';
import { getGame } from '../data/games';

export const bugStatuses = ['open', 'doing', 'done'] as const;
export type BugStatus = (typeof bugStatuses)[number];

export const bugStatusLabel: Record<BugStatus, string> = {
  open: '待处理',
  doing: '处理中',
  done: '已修好',
};

export type BugReport = {
  id: number;
  userId: number;
  username: string;
  nameNo: number;
  title: string;
  body: string;
  gameSlug: string | null;
  gameTitle: string | null;
  image: string | null;
  status: BugStatus;
  createdAt: number;
};

type BugRow = {
  id: number;
  userId: number;
  username: string;
  nameNo: number;
  title: string;
  body: string;
  gameSlug: string | null;
  image: string | null;
  status: BugStatus;
  createdAt: number;
};

db.exec(`
  CREATE TABLE IF NOT EXISTS bugs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    game_slug TEXT,
    image TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'doing', 'done')),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bugs_created ON bugs(created_at DESC);
`);

function mapBug(row: BugRow): BugReport {
  const game = row.gameSlug ? getGame(row.gameSlug) : undefined;
  return {
    ...row,
    gameTitle: game?.title ?? null,
  };
}

export function isBugStatus(value: string): value is BugStatus {
  return (bugStatuses as readonly string[]).includes(value);
}

export function canModerateBugs(user: { username: string; admin?: boolean } | null): boolean {
  if (!user) return false;
  if (user.admin) return true;
  return user.username.toLocaleLowerCase() === 'cleber';
}

export function createBug(
  userId: number,
  title: string,
  body: string,
  gameSlug: string | null,
  image: string | null,
): number {
  const result = db
    .prepare(
      `INSERT INTO bugs (user_id, title, body, game_slug, image, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?)`,
    )
    .run(userId, title, body, gameSlug, image, Date.now());
  return Number(result.lastInsertRowid);
}

export function listBugs(status: BugStatus | null = null, limit = 80): BugReport[] {
  const sql = `SELECT bugs.id, bugs.user_id AS userId, users.display_name AS username, users.name_no AS nameNo,
              bugs.title, bugs.body, bugs.game_slug AS gameSlug, bugs.image, bugs.status, bugs.created_at AS createdAt
       FROM bugs JOIN users ON users.id = bugs.user_id
       ${status ? 'WHERE bugs.status = ?' : ''}
       ORDER BY bugs.created_at DESC
       LIMIT ?`;
  const rows = (status ? db.prepare(sql).all(status, limit) : db.prepare(sql).all(limit)) as BugRow[];
  return rows.map(mapBug);
}

export function getBug(id: number): BugReport | undefined {
  const row = db
    .prepare(
      `SELECT bugs.id, bugs.user_id AS userId, users.display_name AS username, users.name_no AS nameNo,
              bugs.title, bugs.body, bugs.game_slug AS gameSlug, bugs.image, bugs.status, bugs.created_at AS createdAt
       FROM bugs JOIN users ON users.id = bugs.user_id
       WHERE bugs.id = ?`,
    )
    .get(id) as BugRow | undefined;
  return row ? mapBug(row) : undefined;
}

export function setBugStatus(id: number, status: BugStatus): void {
  db.prepare('UPDATE bugs SET status = ? WHERE id = ?').run(status, id);
}

export function bugCounts(): { all: number; open: number; doing: number; done: number } {
  const all = db.prepare('SELECT COUNT(*) AS n FROM bugs').get() as { n: number };
  const open = db.prepare(`SELECT COUNT(*) AS n FROM bugs WHERE status = 'open'`).get() as { n: number };
  const doing = db.prepare(`SELECT COUNT(*) AS n FROM bugs WHERE status = 'doing'`).get() as { n: number };
  const done = db.prepare(`SELECT COUNT(*) AS n FROM bugs WHERE status = 'done'`).get() as { n: number };
  return { all: Number(all.n), open: Number(open.n), doing: Number(doing.n), done: Number(done.n) };
}
