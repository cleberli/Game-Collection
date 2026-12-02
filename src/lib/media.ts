import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const uploadDir = path.join(process.cwd(), 'data', 'uploads');
const types: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

export async function saveImage(file: File): Promise<string> {
  if (file.size === 0) throw new Error('empty');
  if (file.size > 2 * 1024 * 1024) throw new Error('large');
  const ext = types[file.type];
  if (!ext) throw new Error('type');
  fs.mkdirSync(uploadDir, { recursive: true });
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(uploadDir, name), Buffer.from(await file.arrayBuffer()));
  return `/media/${name}`;
}

export function removeUpload(publicPath: string | null): void {
  if (!publicPath?.startsWith('/media/')) return;
  const name = publicPath.slice('/media/'.length);
  if (!/^[0-9]+-[a-f0-9]+\.(png|jpg|gif|webp)$/.test(name)) return;
  const file = path.join(uploadDir, name);
  if (file.startsWith(uploadDir) && fs.existsSync(file)) fs.unlinkSync(file);
}

export function readUpload(name: string): { file: string; type: string } | null {
  if (!/^[0-9]+-[a-f0-9]+\.(png|jpg|gif|webp)$/.test(name)) return null;
  const file = path.join(uploadDir, name);
  if (!file.startsWith(uploadDir) || !fs.existsSync(file)) return null;
  const ext = name.split('.').pop();
  const type = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  return { file, type };
}
