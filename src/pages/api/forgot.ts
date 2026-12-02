import type { APIRoute } from 'astro';
import {
  changePassword,
  getSecurityByUsername,
  sameOrigin,
  validatePassword,
  verifySecurityAnswer,
} from '../../lib/auth';

export const POST: APIRoute = async ({ request, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  const form = await request.formData();
  const step = String(form.get('step') ?? '');
  const username = String(form.get('username') ?? '').trim();

  if (step === 'lookup') {
    if (!username) return redirect('/forgot?error=user');
    const security = getSecurityByUsername(username);
    if (!security) return redirect(`/forgot?error=nosec&username=${encodeURIComponent(username)}`);
    return redirect(`/forgot?step=reset&username=${encodeURIComponent(username)}`);
  }

  if (step === 'reset') {
    const answer = String(form.get('answer') ?? '');
    const next = String(form.get('next') ?? '');
    const confirm = String(form.get('confirm') ?? '');
    const security = getSecurityByUsername(username);
    if (!security) return redirect('/forgot?error=nosec');
    if (!verifySecurityAnswer(security.id, answer)) {
      return redirect(`/forgot?step=reset&username=${encodeURIComponent(username)}&error=answer`);
    }
    if (validatePassword(next)) {
      return redirect(`/forgot?step=reset&username=${encodeURIComponent(username)}&error=weak`);
    }
    if (next !== confirm) {
      return redirect(`/forgot?step=reset&username=${encodeURIComponent(username)}&error=confirm`);
    }
    changePassword(security.id, next);
    return redirect('/login?reset=1');
  }

  return redirect('/forgot');
};
