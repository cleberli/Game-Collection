import type { APIRoute } from 'astro';
import fs from 'node:fs';
import { readUpload } from '../../lib/media';

export const GET: APIRoute = ({ params }) => {
  const found = readUpload(params.name ?? '');
  if (!found) return new Response('找不到图片', { status: 404 });
  const bytes = fs.readFileSync(found.file);
  return new Response(bytes, {
    headers: { 'Content-Type': found.type, 'Cache-Control': 'public, max-age=86400' },
  });
};
