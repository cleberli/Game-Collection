import { db } from './db';

export type FollowPerson = {
  id: number;
  displayName: string;
  nameNo: number;
  avatar: string | null;
  bio: string;
};

type PersonRow = {
  id: number;
  display_name: string;
  name_no: number;
  avatar: string | null;
  bio: string | null;
};

function mapPerson(row: PersonRow): FollowPerson {
  return {
    id: row.id,
    displayName: row.display_name,
    nameNo: row.name_no,
    avatar: row.avatar,
    bio: row.bio ?? '',
  };
}

export function followUser(followerId: number, followeeId: number): void {
  if (followerId === followeeId) return;
  db.prepare('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)').run(
    followerId,
    followeeId,
    Date.now(),
  );
}

export function unfollowUser(followerId: number, followeeId: number): void {
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?').run(followerId, followeeId);
}

export function toggleFollow(followerId: number, followeeId: number): boolean {
  if (followerId === followeeId) return false;
  const existing = db
    .prepare('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND followee_id = ?')
    .get(followerId, followeeId);
  if (existing) {
    unfollowUser(followerId, followeeId);
    return false;
  }
  followUser(followerId, followeeId);
  return true;
}

export function isFollowing(followerId: number, followeeId: number): boolean {
  return Boolean(
    db.prepare('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND followee_id = ?').get(followerId, followeeId),
  );
}

export function followCounts(userId: number): { following: number; followers: number } {
  const following = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?').get(userId) as { n: number };
  const followers = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE followee_id = ?').get(userId) as { n: number };
  return { following: Number(following.n), followers: Number(followers.n) };
}

export function listFollowing(userId: number): FollowPerson[] {
  return (
    db
      .prepare(
        `SELECT users.id, users.display_name, users.name_no, users.avatar, users.bio
         FROM follows JOIN users ON users.id = follows.followee_id
         WHERE follows.follower_id = ?
         ORDER BY follows.created_at DESC`,
      )
      .all(userId) as PersonRow[]
  ).map(mapPerson);
}

export function listFollowers(userId: number): FollowPerson[] {
  return (
    db
      .prepare(
        `SELECT users.id, users.display_name, users.name_no, users.avatar, users.bio
         FROM follows JOIN users ON users.id = follows.follower_id
         WHERE follows.followee_id = ?
         ORDER BY follows.created_at DESC`,
      )
      .all(userId) as PersonRow[]
  ).map(mapPerson);
}

export function followedIds(followerId: number): Set<number> {
  const rows = db.prepare('SELECT followee_id AS id FROM follows WHERE follower_id = ?').all(followerId) as { id: number }[];
  return new Set(rows.map((row) => row.id));
}

export function userExists(id: number): boolean {
  return Boolean(db.prepare('SELECT 1 AS ok FROM users WHERE id = ?').get(id));
}
