import type { APIRoute } from 'astro';
import { sameOrigin, safeNext } from '../../lib/auth';
import { toggleFollow, userExists } from '../../lib/follow';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const next = safeNext(form.get('next'));
  if (!locals.user) return redirect(`/login?next=${encodeURIComponent(next)}`);
  const userId = Number(form.get('user'));
  if (!Number.isInteger(userId) || userId === locals.user.id || !userExists(userId)) return redirect(next);
  toggleFollow(locals.user.id, userId);
  return redirect(next);
};
