const IMG_RE = /!\[.*?\]\((\/(?:media|stickers)\/[A-Za-z0-9._/-]+)\)/g;

export type RichBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; src: string };

export function isAllowedImageSrc(src: string): boolean {
  return /^\/media\/[0-9]+-[a-f0-9]+\.(png|jpg|gif|webp)$/.test(src) || /^\/stickers\/[A-Za-z0-9._/-]+$/.test(src);
}

export function parseRichBody(body: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  let last = 0;
  const source = body.replace(/\r\n/g, '\n');
  for (const match of source.matchAll(IMG_RE)) {
    const index = match.index ?? 0;
    const before = source.slice(last, index).replace(/^\n+|\n+$/g, '');
    if (before.trim()) blocks.push({ type: 'text', text: before });
    const src = match[1];
    if (isAllowedImageSrc(src)) blocks.push({ type: 'image', src });
    last = index + match[0].length;
  }
  const rest = source.slice(last).replace(/^\n+|\n+$/g, '');
  if (rest.trim()) blocks.push({ type: 'text', text: rest });
  if (blocks.length === 0 && source.trim()) blocks.push({ type: 'text', text: source.trim() });
  return blocks;
}

export function stripRichBody(body: string): string {
  return body
    .replace(IMG_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function firstRichImage(body: string): string | null {
  for (const block of parseRichBody(body)) {
    if (block.type === 'image' && block.src.startsWith('/media/')) return block.src;
  }
  return null;
}
