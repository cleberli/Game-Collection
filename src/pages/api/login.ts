import type { APIRoute } from 'astro';
import { createSession, findUserByName, sameOrigin, safeNext, verifyPassword } from '../../lib/auth';
import { verifyMathCaptcha } from '../../lib/captcha';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  const next = safeNext(form.get('next'));
  if (!verifyMathCaptcha(String(form.get('captcha_token') ?? ''), String(form.get('captcha') ?? ''))) {
    return redirect(`/login?error=captcha&next=${encodeURIComponent(next)}`);
  }
  const user = findUserByName(username);

  if (!user || !verifyPassword(password, user.password_hash)) return redirect(`/login?error=bad&next=${encodeURIComponent(next)}`);
  createSession(user.id, cookies);
  return redirect(next);
};
