import type { APIRoute } from 'astro';
import {
  getUserAuthById,
  sameOrigin,
  setSecurity,
  validateSecurityAnswer,
  validateSecurityQuestion,
  verifyPassword,
} from '../../lib/auth';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!sameOrigin(request)) return new Response('来源不对', { status: 403 });
  if (!locals.user) return redirect('/login?next=/account/security');

  const form = await request.formData();
  const password = String(form.get('password') ?? '');
  const question = String(form.get('question') ?? '');
  const answer = String(form.get('answer') ?? '');
  const confirm = String(form.get('confirm') ?? '');

  const auth = getUserAuthById(locals.user.id);
  if (!auth || !verifyPassword(password, auth.password_hash)) {
    return redirect('/account/security?error=password');
  }
  if (validateSecurityQuestion(question)) return redirect('/account/security?error=question');
  if (validateSecurityAnswer(answer)) return redirect('/account/security?error=answer');
  if (answer.trim() !== confirm.trim()) return redirect('/account/security?error=confirm');

  setSecurity(locals.user.id, question, answer);
  return redirect('/account/security?saved=1');
};
