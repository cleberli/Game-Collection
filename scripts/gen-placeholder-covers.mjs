/**
 * Generate SVG title-card covers for games still missing artwork.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const coversDir = path.join(root, 'public/covers');
const coversTsPath = path.join(root, 'src/data/covers.ts');

const { games } = await import(pathToFileURL(path.join(root, 'src/data/games.ts')).href);
const { covers: existing } = await import(pathToFileURL(coversTsPath).href);

function hashHue(slug) {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 360;
}

function escapeXml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapTitle(title, maxChars = 18) {
  const words = title.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function svgFor(game) {
  const hue = hashHue(game.slug);
  const hue2 = (hue + 40) % 360;
  const lines = wrapTitle(game.title);
  const startY = lines.length === 1 ? 168 : lines.length === 2 ? 148 : 128;
  const titleTspans = lines
    .map((line, i) => `<tspan x="48" dy="${i === 0 ? 0 : 42}">${escapeXml(line)}</tspan>`)
    .join('');
  const genre = escapeXml(game.genre || 'AI Web Game');
  const no = String(game.id).padStart(3, '0');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue} 42% 18%)"/>
      <stop offset="55%" stop-color="hsl(${hue2} 38% 12%)"/>
      <stop offset="100%" stop-color="#0c0a16"/>
    </linearGradient>
    <radialGradient id="glow" cx="20%" cy="15%" r="70%">
      <stop offset="0%" stop-color="hsl(${hue} 80% 58% / 0.45)"/>
      <stop offset="100%" stop-color="hsl(${hue} 80% 58% / 0)"/>
    </radialGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg)"/>
  <rect width="960" height="540" fill="url(#glow)"/>
  <rect x="28" y="28" width="904" height="484" fill="none" stroke="hsl(${hue} 70% 72% / 0.35)" stroke-width="3"/>
  <text x="48" y="72" fill="hsl(${hue} 70% 78%)" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="2">NO.${no}</text>
  <text x="48" y="${startY}" fill="#eeebf8" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="800">${titleTspans}</text>
  <text x="48" y="470" fill="#aaa3c9" font-family="Segoe UI, Arial, sans-serif" font-size="24">${genre}</text>
</svg>
`;
}

function writeCoversTs(map) {
  const entries = Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  const body = entries.map(([slug, p]) => `  '${slug}': '${p}',`).join('\n');
  fs.writeFileSync(
    coversTsPath,
    `export const covers: Record<string, string> = {\n${body}\n};\n\nexport function coverOf(slug: string): string | undefined {\n  return covers[slug];\n}\n`,
  );
}

const map = { ...existing };
let made = 0;

for (const game of games) {
  if (map[game.slug]) continue;
  const file = `${game.slug}.svg`;
  fs.writeFileSync(path.join(coversDir, file), svgFor(game));
  map[game.slug] = `/covers/${file}`;
  made += 1;
}

writeCoversTs(map);
console.log(`generated ${made} svg covers; total mapped ${Object.keys(map).length}/${games.length}`);
