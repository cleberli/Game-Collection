/**
 * Strict pass: only keep Foundplay hits with strong title similarity;
 * unique GitHub repo og; remove previously fuzzy-wrong covers.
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

const AGGREGATOR_GITHUB = new Set([
  'lappemic/awesome-ai-built-games',
  'Glitch-Gaming-Platform/Opensource-AI-Gaming-Projects',
]);

/** Covers from loose fuzzy search that don't match the listed game. */
const DROP = new Set([
  'last-block',
  'neon-arcade-shooter',
  'asteroid-assault',
  'space-rush',
  'fishing-3d',
  'island-trader',
  'hack-thesystem',
  'voxel-island-survival',
  'escape-room-ai-mansion',
  'golf-with-friends-web',
]);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function norm(s) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '');
}

function tokenSet(s) {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !['the', 'and', 'web', 'for', 'with', 'game', 'ai'].includes(t)),
  );
}

function similarEnough(a, b) {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) {
    // Avoid short substring traps like "pong" in longer unrelated titles
    return Math.min(na.length, nb.length) >= 6;
  }
  const ta = tokenSet(a);
  const tb = tokenSet(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter += 1;
  const union = new Set([...ta, ...tb]).size;
  const jaccard = inter / union;
  // Require majority overlap of meaningful tokens
  return jaccard >= 0.6 && inter >= Math.min(2, Math.min(ta.size, tb.size));
}

function extractOgImage(html, baseUrl) {
  const patterns = [
    /property=["']og:image["'][^>]*content=["']([^"']+)["']/i,
    /content=["']([^"']+)["'][^>]*property=["']og:image["']/i,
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
    return !AGGREGATOR_GITHUB.has(`${parts[0]}/${parts[1]}`);
  } catch {
    return false;
  }
}

async function foundplayStrict(title) {
  const res = await fetch(`https://foundplay.io/api/search?q=${encodeURIComponent(title)}`, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const hits = (data.games || []).filter((g) => similarEnough(title, g.title || ''));
  if (!hits.length) return null;
  hits.sort((a, b) => Math.abs(norm(a.title).length - norm(title).length) - Math.abs(norm(b.title).length - norm(title).length));
  return `https://foundplay.io/games/${hits[0].slug}/opengraph-image`;
}

async function githubOg(playUrl) {
  const res = await fetch(playUrl, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`gh ${res.status}`);
  const og = extractOgImage(await res.text(), res.url);
  if (!og) throw new Error('no og');
  return og;
}

const map = { ...existing };

// Drop bad fuzzy covers
for (const slug of DROP) {
  const rel = map[slug];
  if (!rel) continue;
  const file = path.join(root, 'public', rel.replace(/^\//, ''));
  if (fs.existsSync(file)) fs.unlinkSync(file);
  delete map[slug];
  console.log('dropped', slug);
}

const missing = games.filter((g) => !map[g.slug]);
console.log('missing', missing.length);

let ok = 0;
let fail = 0;

for (const game of missing) {
  let saved = null;

  try {
    const url = await foundplayStrict(game.title);
    if (url) saved = await trySave(map, game.slug, url);
  } catch {}

  if (!saved && isUniqueGithub(game.playUrl)) {
    try {
      const og = await githubOg(game.playUrl);
      saved = await trySave(map, game.slug, og);
    } catch {}
  }

  if (saved) {
    ok += 1;
    console.log(`OK ${game.slug} ${saved.bytes}b <- ${saved.from}`);
  } else {
    fail += 1;
  }
  await sleep(120);
}

writeCoversTs(map);

const playableMissing = games.filter((g) => {
  try {
    const host = new URL(g.playUrl).hostname;
    const roundup = ['github.com', 'aigameshare.com', 'vibetoplist.com', 'foundplay.io', 'websim.ai', 'vibecode.game', 'loveaigame.com', 'playable.sh', 'colyseus.io', 'reddit.com', 'threejs.org', 'play.rosebud.ai'].some((h) => host === h || host.endsWith('.' + h) || host.endsWith('colyseus.io'));
    return !roundup && !map[g.slug];
  } catch {
    return !map[g.slug];
  }
});

console.log(`done ok=${ok} fail=${fail} total=${Object.keys(map).length} playable_missing=${playableMissing.map((g) => g.slug).join(',') || 'none'}`);
