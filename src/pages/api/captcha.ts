import type { APIRoute } from 'astro';
import { createMathCaptcha } from '../../lib/captcha';

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(createMathCaptcha()), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
