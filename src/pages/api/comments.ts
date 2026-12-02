import type { APIRoute } from 'astro';
import { sameOrigin, safeNext } from '../../lib/auth';
import { createComment, getThread, stickerPathForUser } from '../../lib/forum';
import { saveImage } from '../../lib/media';
import { moderateText } from '../../lib/moderation';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const next = safeNext(form.get('next'));
  if (!locals.user) return redirect(`/login?next=${encodeURIComponent(next)}`);
  const postId = Number(form.get('post'));
  const body = String(form.get('body') ?? '').trim();
  const thread = getThread(postId);
  const file = form.get('image');
  const stickerId = Number(form.get('sticker') || 0);
  let image: string | null = null;
  try {
    if (file instanceof File && file.size > 0) image = await saveImage(file);
    else if (stickerId) image = stickerPathForUser(locals.user.id, stickerId);
  } catch {
    return redirect(`${next}?error=image`);
  }
  if (!thread || body.length > 500 || (body.length < 1 && !image)) return redirect(`${next}?error=reply`);

  if (body) {
    const verdict = await moderateText({
      itemId: `comment-${locals.user.id}-${postId}-${Date.now()}`,
      content: body,
      source: 'community',
    });
    if (!verdict.ok) {
      return redirect(`${next}?error=${verdict.reason === 'mod_down' ? 'mod_down' : 'moderated'}`);
    }
  }

  createComment(postId, locals.user.id, body, image);
  return redirect(next);
};
