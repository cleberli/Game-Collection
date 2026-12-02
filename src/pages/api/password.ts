import type { APIRoute } from 'astro';
import {
  changePassword,
  getUserAuthById,
  sameOrigin,
  validatePassword,
  verifyPassword,
} from '../../lib/auth';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  if (!locals.user) return redirect('/login?next=/account/password');

  const form = await request.formData();
  const current = String(form.get('current') ?? '');
  const next = String(form.get('next') ?? '');
  const confirm = String(form.get('confirm') ?? '');

  const auth = getUserAuthById(locals.user.id);
  if (!auth || !verifyPassword(current, auth.password_hash)) {
    return redirect('/account/password?error=current');
  }
  if (validatePassword(next)) return redirect('/account/password?error=weak');
  if (next !== confirm) return redirect('/account/password?error=confirm');
  if (verifyPassword(next, auth.password_hash)) return redirect('/account/password?error=same');

  changePassword(locals.user.id, next);
  return redirect('/account/password?saved=1');
};
