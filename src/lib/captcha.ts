import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

const SECRET = process.env.CAPTCHA_SECRET || 'game-collection-captcha-v1';
const TTL_MS = 120 * 1000;

function sign(value: string): string {
  return createHmac('sha256', SECRET).update(value).digest('hex');
}

export function createMathCaptcha(): { question: string; token: string; expiresAt: number } {
  const a = randomInt(2, 9);
  const b = randomInt(2, 9);
  const answer = String(a + b);
  const expiresAt = Date.now() + TTL_MS;
  const token = `${expiresAt}.${sign(`${answer}:${expiresAt}`)}`;
  return { question: `${a} + ${b} = ?`, token, expiresAt };
}

export function verifyMathCaptcha(token: string, answer: string): boolean {
  const raw = String(answer || '').trim();
  if (!/^\d{1,3}$/.test(raw)) return false;
  const [expText, sig] = String(token || '').split('.');
  const exp = Number(expText);
  if (!expText || !sig || !Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = sign(`${raw}:${exp}`);
  try {
    const left = Buffer.from(expected, 'utf8');
    const right = Buffer.from(sig, 'utf8');
    return left.length === right.length && timingSafeEqual(left, right);
  } catch {
    return false;
  }
}
