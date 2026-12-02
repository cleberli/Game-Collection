import type { APIRoute } from 'astro';
import { sameOrigin, safeNext } from '../../lib/auth';
import { addStickerToBar, createUserSticker } from '../../lib/forum';
import { saveImage } from '../../lib/media';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const next = safeNext(form.get('next'));
  if (!locals.user) return redirect(`/login?next=${encodeURIComponent(next)}`);
  const file = form.get('pack');
  const stickerId = Number(form.get('sticker') || 0);
  try {
    if (file instanceof File && file.size > 0) {
      const path = await saveImage(file);
      createUserSticker(locals.user.id, path);
    } else if (!addStickerToBar(locals.user.id, stickerId)) {
      return redirect(`${next}?error=image`);
    }
  } catch {
    return redirect(`${next}?error=image`);
  }
  return redirect(next);
};
