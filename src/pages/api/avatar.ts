import type { APIRoute } from 'astro';
import { sameOrigin, setUserAvatar } from '../../lib/auth';
import { removeUpload, saveImage } from '../../lib/media';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  if (!locals.user) return redirect('/login?next=/account');
  const form = await request.formData();
  const file = form.get('avatar');
  if (!(file instanceof File) || file.size === 0) return redirect('/account?error=empty');
  try {
    const path = await saveImage(file);
    const previous = setUserAvatar(locals.user.id, path);
    if (previous && previous !== path) removeUpload(previous);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'type';
    const known = code === 'empty' || code === 'large' || code === 'type' ? code : 'type';
    return redirect(`/account?error=${known}`);
  }
  return redirect('/account?saved=1');
};
