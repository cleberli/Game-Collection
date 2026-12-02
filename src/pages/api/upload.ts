import type { APIRoute } from 'astro';
import { sameOrigin } from '../../lib/auth';
import { saveImage } from '../../lib/media';

export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return new Response(JSON.stringify({ error: 'origin' }), { status: 403 });
  if (!locals.user) return new Response(JSON.stringify({ error: 'auth' }), { status: 401 });

  const form = await request.formData();
  const file = form.get('image');
  if (!(file instanceof File) || file.size === 0) {
    return new Response(JSON.stringify({ error: 'empty' }), { status: 400 });
  }

  try {
    const path = await saveImage(file);
    return new Response(JSON.stringify({ path }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'image';
    const code = reason === 'large' || reason === 'type' || reason === 'empty' ? reason : 'image';
    return new Response(JSON.stringify({ error: code }), { status: 400 });
  }
};
