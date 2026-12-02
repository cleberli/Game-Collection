import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { db } from './db';

const COOKIE = 'gc_session';
const TWO_WEEKS = 60 * 60 * 24 * 14;

export type PublicUser = {
  id: number;
  username: string;
  displayName: string;
  nameNo: number;
  bio: string;
  createdAt: string;
  avatar: string | null;
  admin: boolean;
};

export function formatIdentity(name: string, no: number): string {
  return `${name} #${no}`;
}

type UserRow = { id: number; username: string; password_hash: string; created_at: number };
type SessionRow = {
  id: number;
  username: string;
  display_name: string;
  name_no: number;
  bio: string | null;
  created_at: number;
  avatar: string | null;
  is_admin?: number;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const actual = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function usernameKey(username: string): string {
  return username.trim().toLocaleLowerCase();
}

export function validateUsername(username: string): string | null {
  const value = username.trim();
  if (!/^[\p{L}\p{N}_]{2,20}$/u.test(value)) return '用户名用 2 到 20 位字母、数字或下划线。';
  return null;
}

export function validateDisplayName(name: string): string | null {
  return validateUsername(name);
}

export function validateBio(bio: string): string | null {
  if (bio.trim().length > 80) return '个性签名最多 80 个字。';
  return null;
}

export function nextNameNo(displayKey: string, exceptId = 0): number {
  const row = db
    .prepare('SELECT COALESCE(MAX(name_no), 0) AS n FROM users WHERE display_key = ? AND id != ?')
    .get(displayKey, exceptId) as { n: number };
  return Number(row.n) + 1;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8 || password.length > 72) return '密码需要 8 到 72 位。';
  return null;
}

export function validateSecurityQuestion(question: string): string | null {
  const value = question.trim();
  if (value.length < 2 || value.length > 40) return '密保问题用 2 到 40 个字。';
  return null;
}

export function validateSecurityAnswer(answer: string): string | null {
  const value = answer.trim();
  if (value.length < 2 || value.length > 40) return '密保答案用 2 到 40 个字。';
  return null;
}

function normalizeAnswer(answer: string): string {
  return answer.trim().toLocaleLowerCase();
}

export function getUserAuthById(userId: number): { id: number; password_hash: string } | undefined {
  return db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(userId) as { id: number; password_hash: string } | undefined;
}

export function changePassword(userId: number, password: string): void {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), userId);
}

export function getSecurityQuestion(userId: number): string | null {
  const row = db.prepare('SELECT security_question FROM users WHERE id = ?').get(userId) as
    | { security_question: string | null }
    | undefined;
  const question = row?.security_question?.trim();
  return question || null;
}

export function hasSecurity(userId: number): boolean {
  const row = db
    .prepare('SELECT security_question, security_answer_hash FROM users WHERE id = ?')
    .get(userId) as { security_question: string | null; security_answer_hash: string | null } | undefined;
  return Boolean(row?.security_question?.trim() && row?.security_answer_hash);
}

export function setSecurity(userId: number, question: string, answer: string): void {
  db.prepare('UPDATE users SET security_question = ?, security_answer_hash = ? WHERE id = ?').run(
    question.trim(),
    hashPassword(normalizeAnswer(answer)),
    userId,
  );
}

export function getSecurityByUsername(username: string): { id: number; question: string } | null {
  const row = db
    .prepare(
      `SELECT id, security_question, security_answer_hash
       FROM users WHERE username_key = ?`,
    )
    .get(usernameKey(username)) as
    | { id: number; security_question: string | null; security_answer_hash: string | null }
    | undefined;
  if (!row?.security_question?.trim() || !row.security_answer_hash) return null;
  return { id: row.id, question: row.security_question.trim() };
}

export function verifySecurityAnswer(userId: number, answer: string): boolean {
  const row = db.prepare('SELECT security_answer_hash FROM users WHERE id = ?').get(userId) as
    | { security_answer_hash: string | null }
    | undefined;
  if (!row?.security_answer_hash) return false;
  return verifyPassword(normalizeAnswer(answer), row.security_answer_hash);
}

export function findUserByName(username: string): UserRow | undefined {
  return db
    .prepare('SELECT id, username, password_hash, created_at FROM users WHERE username_key = ?')
    .get(usernameKey(username)) as UserRow | undefined;
}

export function createUser(username: string, password: string, displayName: string): PublicUser {
  const now = Date.now();
  const login = username.trim();
  const display = displayName.trim();
  const displayKey = display.toLocaleLowerCase();
  const nameNo = nextNameNo(displayKey);
  const result = db
    .prepare(
      `INSERT INTO users (username, username_key, password_hash, created_at, display_name, display_key, name_no)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(login, usernameKey(login), hashPassword(password), now, display, displayKey, nameNo);
  return {
    id: Number(result.lastInsertRowid),
    username: login,
    displayName: display,
    nameNo,
    bio: '',
    createdAt: new Date(now).toISOString(),
    avatar: null,
    admin: false,
  };
}

export function updateProfile(userId: number, displayName: string, bio: string): void {
  const display = displayName.trim();
  const displayKey = display.toLocaleLowerCase();
  const current = db.prepare('SELECT display_key, name_no FROM users WHERE id = ?').get(userId) as
    | { display_key: string; name_no: number }
    | undefined;
  const nameNo = current?.display_key === displayKey ? current.name_no : nextNameNo(displayKey, userId);
  db.prepare('UPDATE users SET display_name = ?, display_key = ?, name_no = ?, bio = ? WHERE id = ?').run(
    display,
    displayKey,
    nameNo,
    bio.trim(),
    userId,
  );
}

export function setUserAvatar(userId: number, avatar: string): string | null {
  const previous = db.prepare('SELECT avatar FROM users WHERE id = ?').get(userId) as { avatar: string | null } | undefined;
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar, userId);
  return previous?.avatar ?? null;
}

export function createSession(userId: number, cookies: AstroCookies): void {
  const id = randomBytes(32).toString('hex');
  const expires = Date.now() + TWO_WEEKS * 1000;
  db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(id, userId, expires);
  cookies.set(COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: TWO_WEEKS,
  });
}

export function clearSession(cookies: AstroCookies): void {
  const token = cookies.get(COOKIE)?.value;
  if (token) db.prepare('DELETE FROM sessions WHERE id = ?').run(token);
  cookies.delete(COOKIE, { path: '/' });
}

export function getPublicUserById(id: number): PublicUser | null {
  const row = db
    .prepare(
      `SELECT id, username, display_name, name_no, bio, created_at, avatar, is_admin
       FROM users WHERE id = ?`,
    )
    .get(id) as SessionRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    nameNo: row.name_no,
    bio: row.bio ?? '',
    createdAt: new Date(row.created_at).toISOString(),
    avatar: row.avatar,
    admin: Number(row.is_admin) === 1,
  };
}

export function currentUser(cookies: AstroCookies): PublicUser | null {
  const token = cookies.get(COOKIE)?.value;
  if (!token) return null;
  const now = Date.now();
  const row = db
    .prepare(
      `SELECT users.id, users.username, users.display_name, users.name_no, users.bio, users.created_at, users.avatar, users.is_admin
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.id = ? AND sessions.expires_at > ?`,
    )
    .get(token, now) as SessionRow | undefined;
  if (!row) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(token);
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    nameNo: row.name_no,
    bio: row.bio ?? '',
    createdAt: new Date(row.created_at).toISOString(),
    avatar: row.avatar,
    admin: Number(row.is_admin) === 1,
  };
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

export function safeNext(value: FormDataEntryValue | null): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/account';
  return value;
}
