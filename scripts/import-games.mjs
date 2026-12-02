import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sheetPath =
  process.argv[2] ||
  path.join(process.env.TEMP || '', 'pokebonk-sheet-180/unzipped/xl/worksheets/sheet1.xml');
const outPath = path.join(__dirname, '../src/data/games.ts');

/** Aggregator / directory hosts — never steal slug/platform via shared URL. */
const AGGREGATOR_HOSTS = new Set([
  'github.com',
  'aigameshare.com',
  'vibetoplist.com',
  'foundplay.io',
  'websim.ai',
  'vibecode.game',
  'loveaigame.com',
  'playable.sh',
  'threejs.org',
  'reddit.com',
  'play.rosebud.ai',
  'itch.io',
]);

/** Known direct-play URLs when the sheet only has a roundup link. */
const KNOWN_PLAY_URLS = new Map([
  ['bashfighter', 'https://bashfighter.com/'],
  ['doomscroll', 'https://gisnep.com/doomscroll/'],
  ['fullsend', 'https://fullsend.game/'],
  ['kanso', 'https://www.kansogame.com/'],
  ['formulaminusone', 'https://fm1.moises.cloud/'],
  ['expotycoon', 'https://expotycoon.com/'],
  ['doudizhu', 'https://doudizhu.pocketplay.win/'],
  ['人生岔路', 'https://lancerlsy.github.io/life-crossroads/'],
  ['fly.pieter.com', 'https://fly.pieter.com/'],
  ['dronesim.com', 'https://dronesim.com/'],
  ['q1.pieter.com(webquake)', 'https://q1.pieter.com/'],
]);

/** Stable slugs for titles we already use in community bars / covers. */
const PREFERRED_SLUGS = new Map([
  ['pokébonk', 'pokebonk'],
  ['pokebonk', 'pokebonk'],
  ['pokésurvivor', 'pokesurvivor'],
  ['pokerogue', 'pokerogue'],
  ['pokérogue', 'pokerogue'],
  ['bashfighter', 'bash-fighter'],
  ['doomscroll', 'doomscroll'],
  ['fullsend', 'full-send'],
  ['kanso', 'kanso'],
  ['formulaminusone', 'formula-minus-one'],
  ['expotycoon', 'expo-tycoon'],
  ['doudizhu', 'doudizhu'],
  ['人生岔路', 'otherlife'],
  ['fly.pieter.com', 'fly-pieter'],
  ['dronesim.com', 'dronesim'],
  ['q1.pieter.com(webquake)', 'web-quake'],
  ['worrrrld!', 'worrrrld'],
]);

const PREFERRED_PLATFORMS = new Map([
  ['pokebonk', '手机/PC'],
  ['pokesurvivor', '手机/PC'],
  ['pokerogue', '手机/PC'],
  ['bash-fighter', '手机/PC'],
  ['doomscroll', '手机'],
  ['full-send', '手机/PC'],
  ['kanso', '手机/PC'],
  ['formula-minus-one', 'PC'],
  ['expo-tycoon', '手机/PC'],
  ['doudizhu', '手机'],
  ['otherlife', '手机'],
  ['fly-pieter', 'PC'],
  ['dronesim', 'PC'],
  ['web-quake', 'PC'],
]);

/** Site-only games not present (or incomplete) in the Excel sheet. */
const EXTRAS = [
  {
    slug: 'full-send',
    title: 'FULL SEND',
    playUrl: 'https://fullsend.game/',
    platform: '手机/PC',
    genre: '竞速',
    stack: 'HTML5 Canvas',
    summary: '打开就能跑的俯视赛车，赛道景物来自 OpenStreetMap，带联机和圈速榜。',
    tools: 'Cursor, Claude · HTML5 Canvas',
    mode: '单人 / 联机',
    highlight: 'Vibe Jam 2026 传送门使用最多',
  },
  {
    slug: 'formula-minus-one',
    title: 'Formula Minus One',
    playUrl: 'https://fm1.moises.cloud/',
    platform: 'PC',
    genre: '未来赛车',
    stack: 'Three.js / WebGPU',
    summary: '反重力赛车，节奏接近 F-Zero 和 Wipeout，用 WebGPU 画出来。',
    tools: 'Codex, Claude · Three.js',
    mode: '单人',
    highlight: '夜间都市赛道，车身贴着地面飞',
  },
  {
    slug: 'expo-tycoon',
    title: 'Expo Tycoon',
    playUrl: 'https://expotycoon.com/',
    platform: '手机/PC',
    genre: '放置经营',
    stack: 'Three.js',
    summary: '从一张桌子把展会做到整座展厅，赛季跟着月相走，有身价排行榜。',
    tools: 'Claude Code · Three.js',
    mode: '单人 / 排行榜',
    highlight: '打开网页就能经营，进度存在云端',
  },
  {
    slug: 'kanso',
    title: 'Kanso',
    playUrl: 'https://www.kansogame.com/',
    platform: '手机/PC',
    genre: '休闲',
    stack: 'Three.js',
    summary: '在安静的场景里培育会自己生长的数字盆景。',
    tools: 'Three.js',
    mode: '单人',
    highlight: 'Vibe Jam 2026 最禅',
  },
  {
    slug: 'doudizhu',
    title: '斗地主',
    playUrl: 'https://doudizhu.pocketplay.win/',
    platform: '手机',
    genre: '棋牌',
    stack: '网页',
    summary: '叫分当地主，两个农民联手。可以打电脑、随机在线桌，或用房间码约朋友。',
    tools: 'Claude Code',
    mode: '单人 / 三人在线',
    highlight: '中文规则的三人牌局，打开就能打',
  },
  {
    slug: 'otherlife',
    title: '人生岔路',
    playUrl: 'https://lancerlsy.github.io/life-crossroads/',
    platform: '手机',
    genre: '人生模拟',
    stack: 'React / Canvas',
    summary: '出生靠抽签，之后每一步自己选。关系、开销和旅行会把时间线岔开。',
    tools: 'Codex · React',
    mode: '单人',
    highlight: '中文像素人生，覆盖一百多个国家和地区',
  },
];

function decode(value) {
  return value
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function cleanTitle(title) {
  return title
    .replace(/\s*[（(]\s*参考基准\s*[）)]\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleKey(title) {
  return cleanTitle(title)
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[!！?？·•]/g, '')
    .replace(/\s+/g, '');
}

function slugify(title, id) {
  const preferred = PREFERRED_SLUGS.get(titleKey(title));
  if (preferred) return preferred;
  const slug = title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || `game-${id}`;
}

function normalizeUrl(url) {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = '';
    let href = parsed.toString();
    if (href.endsWith('/') && parsed.pathname !== '/') href = href.slice(0, -1);
    return href.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function isAggregatorUrl(url) {
  const host = hostOf(url);
  if (!host) return false;
  if (AGGREGATOR_HOSTS.has(host)) return true;
  if (host.endsWith('colyseus.io')) return true;
  if (host.endsWith('.reddit.com')) return true;
  if (url.includes('/jams/')) return true;
  return false;
}

function guessPlatform(game) {
  const blob = [game.title, game.genre, game.stack, game.summary, game.mode, game.highlight].join(' ');
  if (/手机|触控|触摸|移动端|平板/.test(blob)) return '手机/PC';
  if (/棋牌|斗地主|人生模拟|滚动射击|你画我猜|塔罗/.test(blob)) return '手机';
  if (/第一人称射击|FPS|RTS|即时战略|键鼠|Web Quake|雷神|机甲|卡丁车|WebGPU|空战|无人机|开放城市|4X/.test(blob)) {
    return 'PC';
  }
  if (/2D|Canvas|像素|HTML5|Pixi/.test(game.stack) && !/3D|WebGL|Three\.js/.test(game.stack)) {
    return '手机/PC';
  }
  return 'PC';
}

function parseRows(xml) {
  const rows = [];
  for (const match of xml.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = {};
    for (const cell of match[2].matchAll(/<c [^>]*\/>|<c [^>]*>[\s\S]*?<\/c>/g)) {
      const ref = cell[0].match(/r="([A-Z]+)\d+"/)?.[1];
      const type = cell[0].match(/\st="([^"]+)"/)?.[1];
      let value = '';
      if (type === 'inlineStr' || cell[0].includes('<is>')) {
        value = [...cell[0].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('');
      } else {
        value = cell[0].match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '';
      }
      if (ref) cells[ref] = decode(value.trim());
    }
    rows.push({ r: Number(match[1]), cells });
  }
  return rows;
}

function loadExisting() {
  if (!fs.existsSync(outPath)) return [];
  const src = fs.readFileSync(outPath, 'utf8');
  const match = src.match(/export const games: Game\[\] = (\[[\s\S]*?\]);\n\nexport function getGame/);
  if (!match) return [];
  try {
    return JSON.parse(match[1]);
  } catch {
    return [];
  }
}

function resolvePlayUrl(title, sheetUrl) {
  const known = KNOWN_PLAY_URLS.get(titleKey(title));
  if (known) return known;
  // Prefer a previous direct-play URL over a sheet aggregator link.
  return sheetUrl;
}

function uniqueSlug(base, seen) {
  let slug = base;
  let n = 2;
  while (seen.has(slug)) {
    slug = `${base}-${n++}`;
  }
  seen.add(slug);
  return slug;
}

const xml = fs.readFileSync(sheetPath, 'utf8');
const existing = loadExisting();
const byTitle = new Map(existing.map((game) => [titleKey(game.title), game]));

// Only index unique, non-aggregator play URLs for secondary matching.
const urlCounts = new Map();
for (const game of existing) {
  if (isAggregatorUrl(game.playUrl)) continue;
  const key = normalizeUrl(game.playUrl);
  urlCounts.set(key, (urlCounts.get(key) || 0) + 1);
}
const byUniqueUrl = new Map();
for (const game of existing) {
  if (isAggregatorUrl(game.playUrl)) continue;
  const key = normalizeUrl(game.playUrl);
  if (urlCounts.get(key) === 1) byUniqueUrl.set(key, game);
}

const seenSlug = new Set();
const games = [];
const importedTitles = new Set();

for (const row of parseRows(xml)) {
  if (row.r < 5 || !row.cells.B || !row.cells.C) continue;
  const id = Number(row.cells.A);
  if (!Number.isFinite(id)) continue;

  const title = cleanTitle(row.cells.B);
  const sheetUrl = row.cells.C.trim();
  const prev = byTitle.get(titleKey(title)) || byUniqueUrl.get(normalizeUrl(sheetUrl));

  let playUrl = resolvePlayUrl(title, sheetUrl);
  // If sheet has aggregator but we previously had a direct URL for same title, keep direct.
  if (isAggregatorUrl(playUrl) && prev?.playUrl && !isAggregatorUrl(prev.playUrl)) {
    playUrl = prev.playUrl;
  }

  // Always derive slug from title (preferred map / slugify). Never inherit corrupted
  // prev slugs from aggregator URL collisions (e.g. many games stuck as "worrrrld").
  const slug = uniqueSlug(slugify(title, id), seenSlug);

  const draft = {
    id,
    slug,
    title: prev?.title && titleKey(prev.title) === titleKey(title) ? prev.title : title,
    playUrl,
    genre: row.cells.D || prev?.genre || '',
    stack: row.cells.E || prev?.stack || '',
    summary: row.cells.F || prev?.summary || '',
    tools: row.cells.G || prev?.tools || '',
    mode: row.cells.H || prev?.mode || '',
    highlight: row.cells.I || prev?.highlight || '',
  };

  const platform =
    PREFERRED_PLATFORMS.get(slug) ||
    prev?.platform ||
    guessPlatform(draft);

  games.push({ ...draft, platform });
  importedTitles.add(titleKey(title));
}

let nextId = Math.max(0, ...games.map((g) => g.id)) + 1;
for (const extra of EXTRAS) {
  if (importedTitles.has(titleKey(extra.title))) {
    // Already in sheet — ensure known direct URL / platform win.
    const hit = games.find((g) => titleKey(g.title) === titleKey(extra.title));
    if (hit) {
      if (isAggregatorUrl(hit.playUrl) || KNOWN_PLAY_URLS.has(titleKey(extra.title))) {
        hit.playUrl = extra.playUrl;
      }
      hit.platform = extra.platform || hit.platform;
      if (!hit.summary && extra.summary) hit.summary = extra.summary;
    }
    continue;
  }
  const slug = uniqueSlug(extra.slug, seenSlug);
  games.push({
    id: nextId++,
    slug,
    title: extra.title,
    playUrl: extra.playUrl,
    platform: extra.platform,
    genre: extra.genre,
    stack: extra.stack,
    summary: extra.summary,
    tools: extra.tools,
    mode: extra.mode,
    highlight: extra.highlight,
  });
  importedTitles.add(titleKey(extra.title));
}

const directories = [
  {
    title: 'AIGameShare',
    playUrl: 'https://www.aigameshare.com/vibe-coded-games',
    scale: '590+ 款',
    summary: '按 AI 模型分类，并带有游玩时长统计。',
    image: '/sites/aigameshare.jpg',
  },
  {
    title: 'Foundplay.io',
    playUrl: 'https://foundplay.io/',
    scale: '3,494+ 款',
    summary: '免下载网页游戏导航，收录 Vibe Jam 与独立 AI 网页游戏。',
    image: '/sites/foundplay.jpg',
  },
  {
    title: 'VibeTopList',
    playUrl: 'https://vibetoplist.com/',
    scale: '500+ 款',
    summary: '按 Vibe Coded / Agentic AI 与开发阶段筛选，带玩家投票榜。',
    image: '/sites/aigameshare.jpg',
  },
  {
    title: 'Awesome AI-Built Games',
    playUrl: 'https://github.com/lappemic/awesome-ai-built-games',
    scale: '150+ 款精选',
    summary: 'GitHub 上的开源清单，筛选可玩性高、代码大部分由 AI 编写的作品。',
    image: '/sites/awesome.png',
  },
  {
    title: 'itch.io AI-Code',
    playUrl: 'https://itch.io/games/ai-code/platform-web',
    scale: '数千款',
    summary: '独立游戏平台上标记为 AI-Assisted Code 的网页游戏专区。',
    image: '/sites/itch.svg',
  },
  {
    title: 'Vibe Jam',
    playUrl: 'https://colyseus.io/blog/vibe-jam-2026/',
    scale: '2,000+ 款参赛作',
    summary: 'Pieter Levels 发起的 AI 编程游戏比赛归档，覆盖 2025 与 2026。',
    image: '/sites/vibejam.png',
  },
  {
    title: 'WebSim.ai',
    playUrl: 'https://websim.ai/',
    scale: '数万款',
    summary: 'AI 即时生成网页游戏社区，可游玩或二创他人作品。',
    image: '/sites/foundplay.jpg',
  },
  {
    title: 'Playable.sh',
    playUrl: 'https://playable.sh/',
    scale: '200+ 款精品',
    summary: '收录 Vibe Jam 参赛作与免下载网页小游戏。',
    image: '/sites/aigameshare.jpg',
  },
];

const body = `export type Platform = 'PC' | '手机' | '手机/PC';

export type Game = {
  id: number;
  slug: string;
  title: string;
  playUrl: string;
  platform: Platform;
  genre: string;
  stack: string;
  summary: string;
  tools: string;
  mode: string;
  highlight: string;
};

export const games: Game[] = ${JSON.stringify(games, null, 2)};

export function getGame(slug: string): Game | undefined {
  return games.find((game) => game.slug === slug);
}

export function gameSearchText(game: Game): string {
  return [game.title, game.platform, game.genre, game.summary, game.stack, game.tools, game.mode, game.highlight].join(' ').toLowerCase();
}

export function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\\./, '');
}

export function allPlatforms(): Platform[] {
  return ['手机/PC', '手机', 'PC'];
}

export function allGenres(): string[] {
  return [...new Set(games.map((game) => game.genre))];
}

/** Roundup / directory pages are not a single playable game. */
export function isRoundup(url: string): boolean {
  const host = new URL(url).hostname.replace(/^www\\./, '');
  return host === 'github.com'
    || host.endsWith('colyseus.io')
    || url.includes('/jams/')
    || host === 'aigameshare.com'
    || host === 'vibetoplist.com'
    || host === 'foundplay.io'
    || host === 'websim.ai'
    || host === 'vibecode.game'
    || host === 'loveaigame.com'
    || host === 'play.rosebud.ai'
    || host === 'playable.sh'
    || host === 'threejs.org'
    || host === 'reddit.com'
    || host.endsWith('.reddit.com');
}

/** Hosts that are commonly unreachable in mainland China without a proxy. */
export function needsProxy(url: string): boolean {
  const host = new URL(url).hostname.replace(/^www\\./, '');
  return host === 'github.com'
    || host.endsWith('.github.io')
    || host === 'itch.io'
    || host.endsWith('.itch.io')
    || host.endsWith('githubusercontent.com')
    || host === 'reddit.com'
    || host.endsWith('.reddit.com');
}

export const proxyNote = '注:该链接/游戏需要梯子哦~';

export type Directory = {
  title: string;
  playUrl: string;
  scale: string;
  summary: string;
  image: string;
};

export const directories: Directory[] = ${JSON.stringify(directories, null, 2)};
`;

fs.writeFileSync(outPath, body);

const playable = games.filter((game) => !isAggregatorUrl(game.playUrl)).length;
const matched = games.filter((game) => byTitle.has(titleKey(game.title))).length;
const slugCounts = new Map();
for (const g of games) slugCounts.set(g.slug, (slugCounts.get(g.slug) || 0) + 1);
const dups = [...slugCounts].filter(([, n]) => n > 1);

console.log(`wrote ${games.length} games (title-matched ${matched}, direct-play ${playable}, extras appended ${games.length - 180})`);
console.log('platforms', Object.fromEntries(['手机/PC', '手机', 'PC'].map((p) => [p, games.filter((g) => g.platform === p).length])));
console.log('dup slugs', dups.length ? dups : 'none');
for (const key of ['pokebonk', 'bash-fighter', 'doomscroll', 'full-send', 'kanso', 'doudizhu', 'otherlife', 'formula-minus-one', 'expo-tycoon']) {
  const g = games.find((x) => x.slug === key);
  console.log(key, g ? `${g.playUrl} | ${g.platform}` : 'MISSING');
}
