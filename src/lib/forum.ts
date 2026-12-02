import { randomBytes, scryptSync } from 'node:crypto';
import { games } from '../data/games';
import { db } from './db';
import { seedCommunityFlavor, seedDemoSocial, seedDeployReplies, seedRulesReplies } from './seed';

export type Bar = { slug: string; title: string; posts: number; lastAt: number | null };
export type ModerationStatus = 'published' | 'rejected';

export type Thread = {
  id: number;
  userId: number;
  title: string;
  body: string;
  image: string | null;
  username: string;
  nameNo: number;
  createdAt: number;
  comments: number;
  likes: number;
  pinned: number;
  admin: number;
  moderationStatus: ModerationStatus;
  followed?: boolean;
};
export type Floor = {
  id: number;
  userId: number;
  body: string;
  image: string | null;
  username: string;
  nameNo: number;
  createdAt: number;
  likes: number;
  liked: boolean;
};
export type Sticker = { id: number; path: string; mine: number };

db.exec(`
  CREATE TABLE IF NOT EXISTS bars (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bar_slug TEXT NOT NULL REFERENCES bars(slug),
    user_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS likes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment')),
    target_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, target_type, target_id)
  );
  CREATE TABLE IF NOT EXISTS stickers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    path TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sticker_bar (
    user_id INTEGER NOT NULL,
    sticker_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, sticker_id)
  );
  CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id);
`);

for (const statement of [
  'ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE posts ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE posts ADD COLUMN image TEXT',
  'ALTER TABLE comments ADD COLUMN image TEXT',
  "ALTER TABLE posts ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'published'",
]) {
  try {
    db.exec(statement);
  } catch {
    // Column already exists.
  }
}

const upsertBar = db.prepare(
  'INSERT INTO bars (slug, title) VALUES (?, ?) ON CONFLICT(slug) DO UPDATE SET title = excluded.title',
);
upsertBar.run('general', '综合讨论');
for (const game of games) upsertBar.run(game.slug, game.title);

const adminKey = '管理员'.toLocaleLowerCase();
const adminRow = db.prepare('SELECT id FROM users WHERE username_key = ?').get(adminKey) as { id: number } | undefined;
let adminId = adminRow?.id;
if (!adminId) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(randomBytes(24).toString('hex'), salt, 32).toString('hex');
  const created = db
    .prepare(
      `INSERT INTO users (username, username_key, password_hash, created_at, is_admin, display_name, display_key, name_no)
       VALUES (?, ?, ?, ?, 1, ?, ?, 1)`,
    )
    .run('管理员', adminKey, `${salt}:${hash}`, Date.now(), '管理员', adminKey);
  adminId = Number(created.lastInsertRowid);
} else {
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(adminId);
}

const rulesTitle = '社区规矩';
const rulesBody = `欢迎来到 Game Collection 社区。这里按游戏分吧，发帖、回帖和点赞前先看这几条。

1. 合法发言。不讨论、不传播违法内容，包括盗版资源、外挂、破解和账号交易。

2. 对事不对人。可以争论玩法，不要人身攻击、辱骂、歧视或带节奏。

3. 发到对应的吧。某个游戏的讨论发到那个游戏吧，和具体游戏无关的发到综合讨论吧。

4. 标题写清楚。让别人不用点开就知道你在提问、分享还是反馈。

5. 不刷屏，不打广告。同一内容不要重复发，也不要发和游戏无关的推广。

6. 转载请注明出处。引用攻略、图片或视频时，写上原作者或来源链接。

7. 违规内容会被处理。严重或反复违规的帖子会被删除，相关账号会被限制发言。

有疑问可以直接在这帖下面回复。`;

const deployTitle = '如何在 PC 上部署「需要部署」的游戏';
const deployBody = `目录里有两类作品：「直接游玩」打开链接就能玩；「需要部署」通常只有 GitHub / 比赛名单地址，没有现成网页，要在自己电脑上跑起来。下面按 PC（Windows）写一遍常用步骤。

一、先确认这是哪一类链接

1. 打开游戏详情，若按钮是「查看来源」，就属于需要部署。

2. 点进去后，优先找真正的游戏仓库：README、Play、Live Demo、itch.io、或仓库里的 package.json / index.html。

3. 如果只是 Awesome 清单、Vibe Jam 归档、AIGameShare 等聚合页，继续点进具体项目再部署。大陆访问 GitHub 可能需要梯子。

二、准备工具（装一次即可）

1. 安装 Git：https://git-scm.com/download/win

2. 多数网页游戏还要 Node.js LTS：https://nodejs.org/ （安装时勾选加入 PATH）

3. 打开「命令提示符」或 PowerShell，执行 git -v 和 node -v，能输出版本号就说明装好了。

三、最常见：GitHub + Node 项目

1. 在仓库页点绿色 Code，复制 HTTPS 地址。

2. 选一个文件夹，执行：

   git clone <仓库地址>
   cd <仓库文件夹名>

3. 看 README。没有说明时，按下面试：

   npm install
   npm run dev
   或 npm start

4. 终端出现 localhost 地址（常见是 http://127.0.0.1:5173 或 :3000）后，用浏览器打开即可本地游玩。

5. 若只有静态文件（有 index.html，没有 package.json）：

   npx --yes serve .
   再打开它给出的本地地址。

四、其他常见情况

1. Python 项目：按 README 建虚拟环境，再 pip install -r requirements.txt，最后按说明启动。

2. 只有构建产物 / dist：用 npx serve dist 或直接用本地静态服务器打开。

3. itch.io 下载包：解压后看里面是 exe、html 还是源码；源码仍按上面 Node/Python 步骤。

4. 缺依赖报错：把完整报错贴到对应游戏吧，并写明你执行到哪一步。

五、在本站怎么找这些游戏

1. 首页点「需要部署」分类浏览。

2. 聚合站入口：/directories ，可去更大的清单继续找源码。

3. 部署成功后欢迎在对应游戏吧发帖分享启动命令，方便后来人。

部署只为个人游玩学习，请遵守原项目许可证，不要传播破解或侵权资源。有问题回这帖或去综合讨论吧提问。`;

const builtinStickers = ['smile', 'cry', 'cool', 'heart', 'game', 'wow', 'sleep', 'party'];
const stickerCount = db.prepare('SELECT COUNT(*) AS n FROM stickers WHERE user_id IS NULL').get() as { n: number };
if (Number(stickerCount.n) === 0) {
  const insertSticker = db.prepare('INSERT INTO stickers (user_id, path, created_at) VALUES (NULL, ?, ?)');
  for (const name of builtinStickers) insertSticker.run(`/stickers/${name}.svg`, Date.now());
}

function ensurePinnedPost(title: string, body: string, createdAt: number) {
  const existing = db
    .prepare(`SELECT id FROM posts WHERE pinned = 1 AND bar_slug = 'general' AND title = ?`)
    .get(title) as { id: number } | undefined;
  if (existing) {
    db.prepare('UPDATE posts SET body = ? WHERE id = ?').run(body, existing.id);
    return existing.id;
  }
  const result = db
    .prepare('INSERT INTO posts (bar_slug, user_id, title, body, created_at, pinned) VALUES (?, ?, ?, ?, ?, 1)')
    .run('general', adminId, title, body, createdAt);
  return Number(result.lastInsertRowid);
}

const rulesId = ensurePinnedPost(rulesTitle, rulesBody, Date.now() - 86_400_000);
const rulesRow = db.prepare('SELECT created_at AS createdAt FROM posts WHERE id = ?').get(rulesId) as {
  createdAt: number;
};
const deployId = ensurePinnedPost(deployTitle, deployBody, rulesRow.createdAt - 60_000);
// Keep 社区规矩 as the first pin (newer created_at), deploy guide second.
if (deployId) {
  db.prepare('UPDATE posts SET created_at = ? WHERE id = ?').run(rulesRow.createdAt - 60_000, deployId);
}
db.prepare('UPDATE posts SET created_at = ? WHERE id = ?').run(rulesRow.createdAt, rulesId);

seedDemoSocial();
seedCommunityFlavor();
seedRulesReplies();
seedDeployReplies();

const publishedOnly = `posts.moderation_status = 'published'`;

const feedSelect = `SELECT posts.id, posts.user_id AS userId, posts.bar_slug AS bar, bars.title AS barTitle, posts.title, posts.body, posts.image,
              users.display_name AS username, users.name_no AS nameNo, users.is_admin AS admin, posts.pinned, posts.created_at AS createdAt,
              posts.moderation_status AS moderationStatus,
              (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) AS comments,
              (SELECT COUNT(*) FROM likes WHERE likes.target_type = 'post' AND likes.target_id = posts.id) AS likes,
              EXISTS(SELECT 1 FROM follows WHERE follows.follower_id = ? AND follows.followee_id = posts.user_id) AS followed
       FROM posts
       JOIN bars ON bars.slug = posts.bar_slug
       JOIN users ON users.id = posts.user_id`;

export type FeedPost = Thread & { bar: string; barTitle: string; followed: boolean };

function mapFeed(rows: object[]): FeedPost[] {
  return rows.map((row) => {
    const post = row as FeedPost & { followed: number; moderationStatus?: string };
    return {
      ...post,
      followed: Number(post.followed) === 1,
      moderationStatus: post.moderationStatus === 'rejected' ? 'rejected' : 'published',
    };
  });
}

export function listFeed(limit = 40, viewerId: number | null = null): FeedPost[] {
  return mapFeed(
    db
      .prepare(
        `${feedSelect}
         WHERE ${publishedOnly}
         ORDER BY posts.pinned DESC,
                  CASE WHEN posts.pinned = 1 THEN posts.created_at ELSE 0 END DESC,
                  CASE WHEN posts.pinned = 0 THEN posts.created_at ELSE 0 END DESC
         LIMIT ?`,
      )
      .all(viewerId ?? 0, limit),
  );
}

export function listFollowingFeed(userId: number, limit = 40): FeedPost[] {
  return mapFeed(
    db
      .prepare(
        `${feedSelect}
         JOIN follows ON follows.followee_id = posts.user_id AND follows.follower_id = ?
         WHERE posts.pinned = 0 AND ${publishedOnly}
         ORDER BY posts.created_at DESC
         LIMIT ?`,
      )
      .all(userId, userId, limit),
  );
}

export function listUserPosts(userId: number, viewerId: number | null = null, limit = 20): FeedPost[] {
  const mine = viewerId != null && viewerId === userId;
  const filter = mine ? 'posts.user_id = ?' : `posts.user_id = ? AND ${publishedOnly}`;
  return mapFeed(
    db
      .prepare(`${feedSelect} WHERE ${filter} ORDER BY posts.created_at DESC LIMIT ?`)
      .all(viewerId ?? 0, userId, limit),
  );
}

export type UserReply = {
  id: number;
  body: string;
  createdAt: number;
  postId: number;
  postTitle: string;
  bar: string;
  barTitle: string;
};

export function listUserReplies(userId: number, limit = 20): UserReply[] {
  return db
    .prepare(
      `SELECT comments.id, comments.body, comments.created_at AS createdAt,
              posts.id AS postId, posts.title AS postTitle,
              posts.bar_slug AS bar, bars.title AS barTitle
       FROM comments
       JOIN posts ON posts.id = comments.post_id
       JOIN bars ON bars.slug = posts.bar_slug
       WHERE comments.user_id = ?
       ORDER BY comments.created_at DESC
       LIMIT ?`,
    )
    .all(userId, limit) as UserReply[];
}

export function listHot(limit = 5): FeedPost[] {
  return mapFeed(
    db
      .prepare(
        `${feedSelect}
         WHERE posts.pinned = 0 AND ${publishedOnly}
         ORDER BY likes + comments DESC, posts.created_at DESC
         LIMIT ?`,
      )
      .all(0, limit),
  );
}

export function listBars(): Bar[] {
  return db
    .prepare(
      `SELECT bars.slug, bars.title,
              COUNT(posts.id) AS posts,
              MAX(COALESCE(comments.created_at, posts.created_at)) AS lastAt
       FROM bars
       LEFT JOIN posts ON posts.bar_slug = bars.slug AND posts.moderation_status = 'published'
       LEFT JOIN comments ON comments.post_id = posts.id
       GROUP BY bars.slug
       ORDER BY CASE WHEN bars.slug = 'general' THEN 0 ELSE 1 END, COUNT(posts.id) DESC, bars.title`,
    )
    .all() as Bar[];
}

/** Game bars ranked by recent discussion heat (posts + replies + likes). */
export function listHotGameSlugs(limit = 5): string[] {
  const rows = db
    .prepare(
      `SELECT bars.slug,
              COUNT(DISTINCT posts.id) AS postCount,
              COUNT(DISTINCT comments.id) AS commentCount,
              (
                SELECT COUNT(*) FROM likes
                JOIN posts liked_posts ON liked_posts.id = likes.target_id
                WHERE likes.target_type = 'post' AND liked_posts.bar_slug = bars.slug
              ) AS likeCount
       FROM bars
       LEFT JOIN posts ON posts.bar_slug = bars.slug AND posts.pinned = 0 AND posts.moderation_status = 'published'
       LEFT JOIN comments ON comments.post_id = posts.id
       WHERE bars.slug != 'general'
       GROUP BY bars.slug
       HAVING postCount > 0
       ORDER BY (postCount * 3 + commentCount * 2 + likeCount) DESC, MAX(posts.created_at) DESC
       LIMIT ?`,
    )
    .all(limit) as { slug: string }[];
  return rows.map((row) => row.slug);
}

export function listBarThreads(bar: string, limit = 5): Thread[] {
  return listThreads(bar).slice(0, limit);
}

export function getBar(slug: string): { slug: string; title: string } | undefined {
  return db.prepare('SELECT slug, title FROM bars WHERE slug = ?').get(slug) as { slug: string; title: string } | undefined;
}

export function listThreads(bar: string): Thread[] {
  return (
    db
      .prepare(
        `SELECT posts.id, posts.user_id AS userId, posts.title, posts.body, posts.image, users.display_name AS username, users.name_no AS nameNo, users.is_admin AS admin, posts.pinned,
              posts.created_at AS createdAt, posts.moderation_status AS moderationStatus,
              (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) AS comments,
              (SELECT COUNT(*) FROM likes WHERE likes.target_type = 'post' AND likes.target_id = posts.id) AS likes
       FROM posts JOIN users ON users.id = posts.user_id
       WHERE posts.bar_slug = ? AND posts.moderation_status = 'published'
       ORDER BY posts.pinned DESC,
                CASE WHEN posts.pinned = 1 THEN posts.created_at ELSE 0 END DESC,
                CASE WHEN posts.pinned = 0 THEN MAX(posts.created_at, COALESCE((SELECT MAX(created_at) FROM comments WHERE post_id = posts.id), 0)) ELSE 0 END DESC`,
      )
      .all(bar) as (Thread & { moderationStatus?: string })[]
  ).map((row) => ({
    ...row,
    moderationStatus: row.moderationStatus === 'rejected' ? 'rejected' : 'published',
  }));
}

export function getPinnedPost(bar: string, title: string): { id: number; title: string } | undefined {
  return db
    .prepare(`SELECT id, title FROM posts WHERE pinned = 1 AND bar_slug = ? AND title = ?`)
    .get(bar, title) as { id: number; title: string } | undefined;
}

export function getThread(id: number): (Thread & { bar: string }) | undefined {
  const row = db
    .prepare(
      `SELECT posts.id, posts.user_id AS userId, posts.bar_slug AS bar, posts.title, posts.body, posts.image, users.display_name AS username, users.name_no AS nameNo, users.is_admin AS admin,
              posts.pinned, posts.created_at AS createdAt, posts.moderation_status AS moderationStatus,
              (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) AS comments,
              (SELECT COUNT(*) FROM likes WHERE likes.target_type = 'post' AND likes.target_id = posts.id) AS likes
       FROM posts JOIN users ON users.id = posts.user_id
       WHERE posts.id = ?`,
    )
    .get(id) as (Thread & { bar: string; moderationStatus?: string }) | undefined;
  if (!row) return undefined;
  return {
    ...row,
    moderationStatus: row.moderationStatus === 'rejected' ? 'rejected' : 'published',
  };
}

export function listFloors(postId: number, userId: number | null): Floor[] {
  return db
    .prepare(
      `SELECT comments.id, comments.user_id AS userId, comments.body, comments.image, users.display_name AS username, users.name_no AS nameNo, comments.created_at AS createdAt,
              (SELECT COUNT(*) FROM likes WHERE likes.target_type = 'comment' AND likes.target_id = comments.id) AS likes,
              EXISTS(SELECT 1 FROM likes WHERE likes.user_id = ? AND likes.target_type = 'comment' AND likes.target_id = comments.id) AS liked
       FROM comments JOIN users ON users.id = comments.user_id
       WHERE comments.post_id = ?
       ORDER BY comments.created_at ASC`,
    )
    .all(userId ?? 0, postId)
    .map((row) => {
      const floor = row as Floor & { liked: number };
      return { ...floor, liked: Number(floor.liked) === 1 };
    });
}

export function likedPost(userId: number | null, postId: number): boolean {
  if (!userId) return false;
  return Boolean(
    db.prepare(`SELECT 1 AS ok FROM likes WHERE user_id = ? AND target_type = 'post' AND target_id = ?`).get(userId, postId),
  );
}

export function createPost(
  bar: string,
  userId: number,
  title: string,
  body: string,
  image: string | null = null,
  moderationStatus: ModerationStatus = 'published',
): number {
  const result = db
    .prepare(
      'INSERT INTO posts (bar_slug, user_id, title, body, image, created_at, moderation_status) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(bar, userId, title, body, image, Date.now(), moderationStatus);
  return Number(result.lastInsertRowid);
}

export function deleteOwnPost(
  postId: number,
  userId: number,
): { ok: true; media: string[] } | { ok: false; reason: 'missing' | 'forbidden' | 'pinned' } {
  const row = db
    .prepare('SELECT id, user_id AS userId, pinned, image, body FROM posts WHERE id = ?')
    .get(postId) as
    | { id: number; userId: number; pinned: number; image: string | null; body: string }
    | undefined;
  if (!row) return { ok: false, reason: 'missing' };
  if (row.userId !== userId) return { ok: false, reason: 'forbidden' };
  if (row.pinned) return { ok: false, reason: 'pinned' };

  const media = new Set<string>();
  if (row.image?.startsWith('/media/')) media.add(row.image);
  for (const match of row.body.matchAll(/!\[[^\]]*\]\((\/media\/[0-9]+-[a-f0-9]+\.(?:png|jpg|gif|webp))\)/g)) {
    media.add(match[1]);
  }

  const commentIds = (
    db.prepare('SELECT id FROM comments WHERE post_id = ?').all(postId) as { id: number }[]
  ).map((item) => item.id);

  db.exec('BEGIN');
  try {
    if (commentIds.length) {
      const placeholders = commentIds.map(() => '?').join(',');
      db.prepare(
        `DELETE FROM likes WHERE target_type = 'comment' AND target_id IN (${placeholders})`,
      ).run(...commentIds);
    }
    db.prepare(`DELETE FROM likes WHERE target_type = 'post' AND target_id = ?`).run(postId);
    db.prepare('DELETE FROM comments WHERE post_id = ?').run(postId);
    db.prepare('DELETE FROM posts WHERE id = ? AND user_id = ?').run(postId, userId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { ok: true, media: [...media] };
}

export function createComment(postId: number, userId: number, body: string, image: string | null): void {
  db.prepare('INSERT INTO comments (post_id, user_id, body, image, created_at) VALUES (?, ?, ?, ?, ?)').run(
    postId,
    userId,
    body,
    image,
    Date.now(),
  );
}

export function listBuiltinStickers(): Sticker[] {
  return db.prepare('SELECT id, path, 0 AS mine FROM stickers WHERE user_id IS NULL ORDER BY id').all() as Sticker[];
}

export function listMyStickers(userId: number): Sticker[] {
  return db
    .prepare(
      `SELECT stickers.id, stickers.path, 1 AS mine
       FROM sticker_bar JOIN stickers ON stickers.id = sticker_bar.sticker_id
       WHERE sticker_bar.user_id = ?
       ORDER BY sticker_bar.created_at DESC`,
    )
    .all(userId) as Sticker[];
}

export function stickerPathForUser(userId: number, stickerId: number): string | null {
  const row = db
    .prepare('SELECT path, user_id FROM stickers WHERE id = ?')
    .get(stickerId) as { path: string; user_id: number | null } | undefined;
  if (!row) return null;
  if (row.user_id !== null && row.user_id !== userId) return null;
  return row.path;
}

export function addStickerToBar(userId: number, stickerId: number): boolean {
  const path = stickerPathForUser(userId, stickerId);
  if (!path) return false;
  db.prepare('INSERT OR IGNORE INTO sticker_bar (user_id, sticker_id, created_at) VALUES (?, ?, ?)').run(userId, stickerId, Date.now());
  return true;
}

export function createUserSticker(userId: number, filePath: string): number {
  const created = db.prepare('INSERT INTO stickers (user_id, path, created_at) VALUES (?, ?, ?)').run(userId, filePath, Date.now());
  const id = Number(created.lastInsertRowid);
  db.prepare('INSERT OR IGNORE INTO sticker_bar (user_id, sticker_id, created_at) VALUES (?, ?, ?)').run(userId, id, Date.now());
  return id;
}

export function toggleLike(
  userId: number,
  type: 'post' | 'comment',
  targetId: number,
): { liked: boolean; count: number } {
  const existing = db
    .prepare('SELECT 1 AS ok FROM likes WHERE user_id = ? AND target_type = ? AND target_id = ?')
    .get(userId, type, targetId);
  if (existing) {
    db.prepare('DELETE FROM likes WHERE user_id = ? AND target_type = ? AND target_id = ?').run(userId, type, targetId);
  } else {
    db.prepare('INSERT INTO likes (user_id, target_type, target_id, created_at) VALUES (?, ?, ?, ?)').run(
      userId,
      type,
      targetId,
      Date.now(),
    );
  }
  const count = db
    .prepare('SELECT COUNT(*) AS n FROM likes WHERE target_type = ? AND target_id = ?')
    .get(type, targetId) as { n: number };
  return { liked: !existing, count: Number(count.n) };
}

export function targetExists(type: 'post' | 'comment', id: number): boolean {
  const table = type === 'post' ? 'posts' : 'comments';
  return Boolean(db.prepare(`SELECT 1 AS ok FROM ${table} WHERE id = ?`).get(id));
}

export function userStats(userId: number): { posts: number; comments: number } {
  const posts = db
    .prepare(`SELECT COUNT(*) AS n FROM posts WHERE user_id = ? AND moderation_status = 'published'`)
    .get(userId) as { n: number };
  const comments = db.prepare('SELECT COUNT(*) AS n FROM comments WHERE user_id = ?').get(userId) as { n: number };
  return { posts: posts.n, comments: comments.n };
}

export function formatTime(ms: number): string {
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms);
}
