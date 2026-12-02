import type { APIRoute } from 'astro';
import { sameOrigin, updateProfile, validateBio, validateDisplayName } from '../../lib/auth';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  if (!locals.user) return redirect('/login?next=/account/edit');
  const form = await request.formData();
  const displayName = String(form.get('displayName') ?? '');
  const bio = String(form.get('bio') ?? '');
  if (validateDisplayName(displayName) || validateBio(bio)) return redirect('/account/edit?error=invalid');
  updateProfile(locals.user.id, displayName, bio);
  return redirect('/account?saved=profile');
};
