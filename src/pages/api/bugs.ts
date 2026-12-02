import type { APIRoute } from 'astro';
import { getGame } from '../../data/games';
import { sameOrigin, safeNext } from '../../lib/auth';
import { canModerateBugs, createBug, getBug, isBugStatus, setBugStatus } from '../../lib/bugs';
import { saveImage } from '../../lib/media';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const next = safeNext(form.get('next') || '/bugs');
  if (!locals.user) return redirect(`/login?next=${encodeURIComponent(next)}`);

  if (form.get('action') === 'status') {
    if (!canModerateBugs(locals.user)) return redirect(next);
    const id = Number(form.get('id'));
    const status = String(form.get('status') ?? '');
    if (!Number.isInteger(id) || !getBug(id) || !isBugStatus(status)) return redirect(next);
    setBugStatus(id, status);
    return redirect(next);
  }

  const title = String(form.get('title') ?? '').trim();
  const body = String(form.get('body') ?? '').trim();
  const slug = String(form.get('game') ?? '').trim();
  const gameSlug = slug && getGame(slug) ? slug : null;
  if (title.length < 2 || title.length > 40 || body.length < 1 || body.length > 2000) {
    return redirect('/bugs?error=invalid');
  }

  let image: string | null = null;
  const file = form.get('image');
  try {
    if (file instanceof File && file.size > 0) image = await saveImage(file);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'image';
    return redirect(`/bugs?error=${reason === 'large' || reason === 'type' ? reason : 'image'}`);
  }

  const id = createBug(locals.user.id, title, body, gameSlug, image);
  return redirect(`/bugs/${id}?sent=1`);
};
