import type { APIRoute } from 'astro';
import { sameOrigin, safeNext } from '../../lib/auth';
import { createPost, getBar, stickerPathForUser } from '../../lib/forum';
import { saveImage } from '../../lib/media';
import { moderateText } from '../../lib/moderation';
import { firstRichImage, stripRichBody } from '../../lib/richbody';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  if (!locals.user) return redirect('/login?next=/community');

  const form = await request.formData();
  const bar = String(form.get('bar') ?? '');
  const title = String(form.get('title') ?? '').trim();
  const body = String(form.get('body') ?? '').trim();
  const fallback = safeNext(form.get('next'));
  const back = getBar(bar) ? `/community/${bar}` : fallback;
  const file = form.get('image');
  const stickerId = Number(form.get('sticker') || 0);

  let image: string | null = firstRichImage(body);
  try {
    if (file instanceof File && file.size > 0) image = await saveImage(file);
    else if (stickerId) image = stickerPathForUser(locals.user.id, stickerId) ?? image;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'image';
    const code = reason === 'large' || reason === 'type' || reason === 'empty' ? reason : 'image';
    return redirect(`${back}?compose=1&error=${code === 'large' || code === 'type' ? code : 'image'}`);
  }

  const plain = stripRichBody(body);
  if (!getBar(bar) || title.length < 2 || title.length > 40 || plain.length < 1 || body.length > 20000) {
    return redirect(`${back}?compose=1&error=post`);
  }

  const verdict = await moderateText({
    itemId: `post-${locals.user.id}-${Date.now()}`,
    content: `${title}\n${plain}`,
    source: 'community',
  });
  if (!verdict.ok) {
    if (verdict.reason === 'mod_down') {
      return redirect(`${back}?compose=1&error=mod_down`);
    }
    createPost(bar, locals.user.id, title, body, image, 'rejected');
    return redirect('/account?moderated=1');
  }

  const id = createPost(bar, locals.user.id, title, body, image);
  return redirect(`/community/${bar}/${id}`);
};
