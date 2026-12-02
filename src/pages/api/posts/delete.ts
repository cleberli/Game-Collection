import type { APIRoute } from 'astro';
import { sameOrigin, safeNext } from '../../../lib/auth';
import { verifyMathCaptcha } from '../../../lib/captcha';
import { deleteOwnPost } from '../../../lib/forum';
import { removeUpload } from '../../../lib/media';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  if (!locals.user) return redirect('/login?next=/account');

  const form = await request.formData();
  const id = Number(form.get('id'));
  const next = safeNext(form.get('next') || '/account');
  const join = next.includes('?') ? '&' : '?';
  const captchaToken = String(form.get('captcha_token') ?? '');
  const captchaAnswer = String(form.get('captcha') ?? '');

  if (!Number.isInteger(id) || id < 1) return redirect(`${next}${join}error=delete`);
  if (!verifyMathCaptcha(captchaToken, captchaAnswer)) {
    return redirect(`${next}${join}error=captcha`);
  }

  const result = deleteOwnPost(id, locals.user.id);
  if (result.ok) {
    for (const path of result.media) removeUpload(path);
    return redirect(`${next}${join}deleted=1`);
  }
  if (result.reason === 'pinned') return redirect(`${next}${join}error=pinned`);
  if (result.reason === 'forbidden') return redirect(`${next}${join}error=forbidden`);
  return redirect(`${next}${join}error=delete`);
};
