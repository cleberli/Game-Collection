import type { APIRoute } from 'astro';
import { sameOrigin, safeNext } from '../../lib/auth';
import { targetExists, toggleLike } from '../../lib/forum';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const next = safeNext(form.get('next'));
  const wantsJson =
    request.headers.get('accept')?.includes('application/json')
    || request.headers.get('x-requested-with') === 'fetch';

  if (!locals.user) {
    if (wantsJson) return Response.json({ ok: false, login: `/login?next=${encodeURIComponent(next)}` }, { status: 401 });
    return redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const type = form.get('type') === 'comment' ? 'comment' : 'post';
  const id = Number(form.get('id'));
  if (!Number.isInteger(id) || !targetExists(type, id)) {
    if (wantsJson) return Response.json({ ok: false }, { status: 400 });
    return redirect(next);
  }

  const result = toggleLike(locals.user.id, type, id);
  if (wantsJson) return Response.json({ ok: true, ...result });
  return redirect(next);
};
