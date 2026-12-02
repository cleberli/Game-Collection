/**
 * Fill missing covers: remap aliases, then try og:image / Foundplay / known URLs.
 * Usage: node scripts/fetch-covers.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const coversDir = path.join(root, 'public/covers');
const coversTsPath = path.join(root, 'src/data/covers.ts');

const { games, isRoundup } = await import(pathToFileURL(path.join(root, 'src/data/games.ts')).href);
const { covers: existing } = await import(pathToFileURL(path.join(root, 'src/data/covers.ts')).href);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** Existing files whose map key no longer matches the game slug. */
const ALIASES = {
  'fly-pieter': 'fly-pieter-com',
  dronesim: 'dronesim-com',
  'web-quake': 'q1-pieter-com-web-quake',
};

/** Direct image URLs we already know. */
const KNOWN = {
  'angry-claudes': 'https://angryclaudes.com/og.png',
  pokeclicker: 'https://www.pokeclicker.com/assets/images/pokeclickerlogo.png',
  'pokepath-td':
    'https://wtvenijbelhueqaaczqf.supabase.co/storage/v1/object/public/covers/1775929668266-cover.webp',
  eyrie: 'https://foundplay.io/games/eyrie/opengraph-image',
};

const EXT_BY_TYPE = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchBuffer(url, { maxBytes = 4_000_000 } = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'image/*,*/*' },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 800) throw new Error(`too small ${buf.length}`);
  if (buf.length > maxBytes) throw new Error(`too large ${buf.length}`);
  return { buf, type, finalUrl: res.url };
}

function extFor(type, url, fallback = '.jpg') {
  if (EXT_BY_TYPE[type]) return EXT_BY_TYPE[type];
  const m = url.match(/\.(jpe?g|png|webp|gif)(?:\?|$)/i);
  return m ? `.${m[1].toLowerCase().replace('jpeg', 'jpg')}` : fallback;
}

function extractOgImage(html, baseUrl) {
  const patterns = [
    /property=["']og:image["'][^>]*content=["']([^"']+)["']/i,
    /content=["']([^"']+)["'][^>]*property=["']og:image["']/i,
    /name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i,
    /content=["']([^"']+)["'][^>]*name=["']twitter:image["']/i,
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

async function ogFromPage(pageUrl) {
  const res = await fetch(pageUrl, {
    headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`page ${res.status}`);
  const html = await res.text();
  const og = extractOgImage(html, res.url);
  if (!og) throw new Error('no og:image');
  return og;
}

function foundplayCandidates(slug, title) {
  const keys = new Set([slug]);
  keys.add(title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  return [...keys].filter(Boolean).map((k) => `https://foundplay.io/games/${k}/opengraph-image`);
}

async function trySave(slug, url) {
  const { buf, type, finalUrl } = await fetchBuffer(url);
  const ext = extFor(type, finalUrl);
  const file = `${slug}${ext}`;
  const dest = path.join(coversDir, file);
  fs.writeFileSync(dest, buf);
  return { path: `/covers/${file}`, bytes: buf.length, from: finalUrl };
}

function writeCoversTs(map) {
  const entries = Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  const body = entries.map(([slug, p]) => `  '${slug}': '${p}',`).join('\n');
  const out = `export const covers: Record<string, string> = {\n${body}\n};\n\nexport function coverOf(slug: string): string | undefined {\n  return covers[slug];\n}\n`;
  fs.writeFileSync(coversTsPath, out);
}

fs.mkdirSync(coversDir, { recursive: true });

const map = { ...existing };

// 1) Remap aliases to current slugs (copy file if needed).
for (const [newSlug, oldSlug] of Object.entries(ALIASES)) {
  const oldPath = map[oldSlug];
  if (!oldPath) continue;
  const src = path.join(root, 'public', oldPath.replace(/^\//, ''));
  if (!fs.existsSync(src)) continue;
  const ext = path.extname(src);
  const destRel = `/covers/${newSlug}${ext}`;
  const dest = path.join(root, 'public', destRel.replace(/^\//, ''));
  if (src !== dest) fs.copyFileSync(src, dest);
  map[newSlug] = destRel;
  delete map[oldSlug];
  console.log(`alias ${oldSlug} -> ${newSlug}`);
}

const missing = games.filter((g) => !map[g.slug]);
console.log(`missing before fetch: ${missing.length}`);

let ok = 0;
let fail = 0;

for (const game of missing) {
  const candidates = [];
  if (KNOWN[game.slug]) candidates.push(KNOWN[game.slug]);
  candidates.push(...foundplayCandidates(game.slug, game.title));

  if (!isRoundup(game.playUrl)) {
    candidates.push(async () => {
      const og = await ogFromPage(game.playUrl);
      // Skip generic aggregator-ish headers
      if (/header\.png|logo\.svg|favicon/i.test(og)) throw new Error('generic og');
      return og;
    });
  }

  // itch.io pattern when title matches known fangames
  if (game.slug === 'pokepath-td') {
    candidates.push('https://khydra98.itch.io/pokepath');
  }

  let saved = null;
  for (const candidate of candidates) {
    try {
      let url = candidate;
      if (typeof candidate === 'function') url = await candidate();
      else if (typeof candidate === 'string' && !/\.(png|jpe?g|webp|gif)(\?|$)/i.test(candidate) && !candidate.includes('opengraph-image')) {
        url = await ogFromPage(candidate);
      }
      saved = await trySave(game.slug, url);
      break;
    } catch {
      // try next
    }
  }

  if (saved) {
    map[game.slug] = saved.path;
    ok += 1;
    console.log(`OK ${game.slug} ${saved.bytes}b <- ${saved.from}`);
  } else {
    fail += 1;
    console.log(`FAIL ${game.slug}`);
  }
  await sleep(120);
}

writeCoversTs(map);
console.log(`done ok=${ok} fail=${fail} total_mapped=${Object.keys(map).length}`);
