/**
 * Second pass: Foundplay search-by-title + unique GitHub repo og:image.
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

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const EXT_BY_TYPE = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const AGGREGATOR_GITHUB = [
  'lappemic/awesome-ai-built-games',
  'Glitch-Gaming-Platform/Opensource-AI-Gaming-Projects',
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function extractOgImage(html, baseUrl) {
  const patterns = [
    /property=["']og:image["'][^>]*content=["']([^"']+)["']/i,
    /content=["']([^"']+)["'][^>]*property=["']og:image["']/i,
    /name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      try {
        return new URL(m[1], baseUrl).toString();
      } catch {
        return m[1];
      }
    }
  }
  return null;
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'image/*,*/*' },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 800) throw new Error(`small ${buf.length}`);
  if (buf.length > 5_000_000) throw new Error(`large ${buf.length}`);
  return { buf, type, finalUrl: res.url };
}

function extFor(type, url) {
  if (EXT_BY_TYPE[type]) return EXT_BY_TYPE[type];
  const m = url.match(/\.(jpe?g|png|webp|gif)(?:\?|$)/i);
  return m ? `.${m[1].toLowerCase().replace('jpeg', 'jpg')}` : '.jpg';
}

async function trySave(map, slug, url) {
  const { buf, type, finalUrl } = await fetchBuffer(url);
  const ext = extFor(type, finalUrl);
  const file = `${slug}${ext}`;
  fs.writeFileSync(path.join(coversDir, file), buf);
  map[slug] = `/covers/${file}`;
  return { bytes: buf.length, from: finalUrl };
}

function writeCoversTs(map) {
  const entries = Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  const body = entries.map(([slug, p]) => `  '${slug}': '${p}',`).join('\n');
  fs.writeFileSync(
    coversTsPath,
    `export const covers: Record<string, string> = {\n${body}\n};\n\nexport function coverOf(slug: string): string | undefined {\n  return covers[slug];\n}\n`,
  );
}

function isUniqueGithub(url) {
  try {
    const u = new URL(url);
    if (u.hostname !== 'github.com') return false;
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return false;
    const repo = `${parts[0]}/${parts[1]}`;
    return !AGGREGATOR_GITHUB.includes(repo);
  } catch {
    return false;
  }
}

async function foundplaySearch(title) {
  const queries = [
    title,
    title.replace(/\s*[（(].*?[）)]\s*/g, '').trim(),
    title.split(/[:：]/)[0].trim(),
  ];
  for (const q of [...new Set(queries)].filter((x) => x.length >= 3)) {
    const res = await fetch(`https://foundplay.io/api/search?q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) continue;
    const data = await res.json();
    const games = data.games || [];
    if (!games.length) continue;
    // Prefer exact-ish title match
    const key = title.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const best =
      games.find((g) => (g.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '') === key)
      || games.find((g) => key.includes((g.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '')) || (g.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '').includes(key))
      || games[0];
    if (best?.slug) return `https://foundplay.io/games/${best.slug}/opengraph-image`;
  }
  return null;
}

async function githubOg(playUrl) {
  const res = await fetch(playUrl, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`gh ${res.status}`);
  const html = await res.text();
  const og = extractOgImage(html, res.url);
  if (!og) throw new Error('no og');
  // Skip github's generic social card for empty repos sometimes still ok
  return og;
}

const map = { ...existing };
const missing = games.filter((g) => !map[g.slug]);
console.log('missing', missing.length);

let ok = 0;
let fail = 0;

for (const game of missing) {
  let saved = null;

  // Foundplay search
  try {
    const url = await foundplaySearch(game.title);
    if (url) saved = await trySave(map, game.slug, url);
  } catch {
    // continue
  }

  // Unique GitHub repo
  if (!saved && isUniqueGithub(game.playUrl)) {
    try {
      const og = await githubOg(game.playUrl);
      saved = await trySave(map, game.slug, og);
    } catch {
      // continue
    }
  }

  if (saved) {
    ok += 1;
    console.log(`OK ${game.slug} ${saved.bytes}b <- ${saved.from}`);
  } else {
    fail += 1;
    console.log(`FAIL ${game.slug}`);
  }
  await sleep(150);
}

writeCoversTs(map);
console.log(`done ok=${ok} fail=${fail} total=${Object.keys(map).length}`);
