import type { APIRoute } from 'astro';
import { createSession, createUser, findUserByName, sameOrigin, safeNext, validateDisplayName, validatePassword, validateUsername } from '../../lib/auth';
import { verifyMathCaptcha } from '../../lib/captcha';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const username = String(form.get('username') ?? '');
  const displayName = String(form.get('displayName') ?? '');
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  const next = safeNext(form.get('next'));
  const back = `/register?next=${encodeURIComponent(next)}`;

  const usernameError = validateUsername(username);
  const displayError = validateDisplayName(displayName);
  const passwordError = validatePassword(password);
  if (usernameError || displayError || passwordError) return redirect(`${back}&error=invalid`);
  if (password !== confirm) return redirect(`${back}&error=mismatch`);
  if (!verifyMathCaptcha(String(form.get('captcha_token') ?? ''), String(form.get('captcha') ?? ''))) {
    return redirect(`${back}&error=captcha`);
  }
  if (findUserByName(username)) return redirect(`${back}&error=taken`);

  let user;
  try {
    user = createUser(username, password, displayName);
  } catch {
    return redirect(`${back}&error=taken`);
  }
  createSession(user.id, cookies);
  return redirect(next === '/account' ? '/account' : next);
};
