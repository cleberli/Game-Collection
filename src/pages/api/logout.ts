import type { APIRoute } from 'astro';
import { clearSession, sameOrigin } from '../../lib/auth';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  clearSession(cookies);
  return redirect('/');
};
