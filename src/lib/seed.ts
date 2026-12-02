import { createUser, findUserByName } from './auth';
import { db } from './db';
import { followUser } from './follow';

const bots = [
  {
    username: 'pixelcat',
    displayName: '像素猫',
    bio: '看到好玩的小游戏就会进来分享。',
    posts: [
      {
        bar: 'general',
        title: '今天又发现一个能直接玩的小游戏',
        body: '目录里那个打开就能玩的挺轻快，操作也不劝退。有人也在玩的话，来回一下你卡在哪。',
        ago: 18 * 60 * 1000,
      },
      {
        bar: 'general',
        title: '求一个适合碎片时间的',
        body: '通勤或者排队的时候想随手点开一局。有推荐的直接游玩吗？',
        ago: 3 * 60 * 60 * 1000,
      },
    ],
  },
  {
    username: 'cloudplay',
    displayName: '云玩家',
    bio: '晚上摸鱼专用账号。',
    posts: [
      {
        bar: 'general',
        title: '求推荐适合晚上摸鱼的',
        body: '不想部署，打开网页就能玩一会儿。你们最近常打开的是哪几个？',
        ago: 42 * 60 * 1000,
      },
    ],
  },
  {
    username: 'nightrun',
    displayName: '夜行者',
    bio: '夜间在线，看到新帖会回。',
    posts: [
      {
        bar: 'general',
        title: '社区规矩看完了',
        body: '先看置顶再说话这个习惯挺好。准备去综合讨论水一贴，也欢迎互关。',
        ago: 80 * 60 * 1000,
      },
    ],
  },
  {
    username: 'chacha',
    displayName: '茶茶',
    bio: '路过点赞，偶尔发一句。',
    posts: [
      {
        bar: 'general',
        title: '头像终于能裁了',
        body: '圆形头像之前老对不齐，现在可以拖和缩放，舒服很多。你们都换头像了吗？',
        ago: 2 * 60 * 60 * 1000,
      },
    ],
  },
];

/** Bot replies under the pinned 社区规矩 post. */
export function seedRulesReplies(): void {
  const done = db.prepare('SELECT 1 AS ok FROM app_flags WHERE key = ?').get('rules_bot_replies');
  if (done) return;

  const rules = db
    .prepare(`SELECT id, created_at AS createdAt FROM posts WHERE pinned = 1 AND bar_slug = 'general' AND title = ?`)
    .get('社区规矩') as { id: number; createdAt: number } | undefined;
  if (!rules) return;

  const password = 'bot-pass-never-login-9x';
  const names = [
    { username: 'pixelcat', displayName: '像素猫' },
    { username: 'cloudplay', displayName: '云玩家' },
    { username: 'nightrun', displayName: '夜行者' },
    { username: 'chacha', displayName: '茶茶' },
    { username: 'guidemoth', displayName: '攻略菌' },
    { username: 'shotfan', displayName: '截图党' },
  ];
  const ids = new Map<string, number>();
  for (const bot of names) {
    let user = findUserByName(bot.username);
    if (!user) {
      const created = createUser(bot.username, password, bot.displayName);
      user = { id: created.id, username: created.username, password_hash: '', created_at: Date.now() };
    }
    ids.set(bot.username, user.id);
  }

  const replies: { user: string; body: string; image: string | null; ago: number }[] = [
    { user: 'pixelcat', body: '规矩看完了，先守规矩再水贴。', image: '/stickers/smile.svg', ago: 5 * 24 * 60 * 60 * 1000 },
    { user: 'cloudplay', body: '合法发言、对事不对人，这两条最重要。', image: null, ago: 4 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000 },
    { user: 'nightrun', body: '发到对应吧这个习惯挺好，游戏讨论别全堆综合讨论。', image: null, ago: 3 * 24 * 60 * 60 * 1000 },
    { user: 'chacha', body: '标题写清楚，别人不用点开就知道在问什么。', image: '/stickers/cool.svg', ago: 2 * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000 },
    { user: 'guidemoth', body: '转载攻略记得写出处，我后面发图也会标来源。', image: '/stickers/game.svg', ago: 30 * 60 * 60 * 1000 },
    { user: 'shotfan', body: '收到，截图也不刷屏，一帖一两张就够。', image: '/stickers/heart.svg', ago: 12 * 60 * 60 * 1000 },
  ];

  const insert = db.prepare(
    'INSERT INTO comments (post_id, user_id, body, image, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const like = db.prepare(
    'INSERT OR IGNORE INTO likes (user_id, target_type, target_id, created_at) VALUES (?, ?, ?, ?)',
  );

  for (const reply of replies) {
    const userId = ids.get(reply.user);
    if (!userId) continue;
    const exists = db
      .prepare('SELECT 1 AS ok FROM comments WHERE post_id = ? AND user_id = ? AND body = ?')
      .get(rules.id, userId, reply.body);
    if (exists) continue;
    const createdAt = Math.max(rules.createdAt + 60_000, Date.now() - reply.ago);
    const result = insert.run(rules.id, userId, reply.body, reply.image, createdAt);
    const commentId = Number(result.lastInsertRowid);
    const liker = [...ids.values()].find((id) => id !== userId);
    if (liker) like.run(liker, 'comment', commentId, createdAt + 60_000);
  }

  like.run(ids.get('pixelcat')!, 'post', rules.id, Date.now() - 10 * 60 * 60 * 1000);
  like.run(ids.get('chacha')!, 'post', rules.id, Date.now() - 9 * 60 * 60 * 1000);

  db.prepare('INSERT OR IGNORE INTO app_flags (key) VALUES (?)').run('rules_bot_replies');
}

/** Bot replies under the pinned deploy guide. */
export function seedDeployReplies(): void {
  const done = db.prepare('SELECT 1 AS ok FROM app_flags WHERE key = ?').get('deploy_bot_replies');
  if (done) return;

  const guide = db
    .prepare(`SELECT id, created_at AS createdAt FROM posts WHERE pinned = 1 AND bar_slug = 'general' AND title = ?`)
    .get('如何在 PC 上部署「需要部署」的游戏') as { id: number; createdAt: number } | undefined;
  if (!guide) return;

  const password = 'bot-pass-never-login-9x';
  const names = [
    { username: 'pixelcat', displayName: '像素猫' },
    { username: 'cloudplay', displayName: '云玩家' },
    { username: 'nightrun', displayName: '夜行者' },
    { username: 'chacha', displayName: '茶茶' },
    { username: 'guidemoth', displayName: '攻略菌' },
    { username: 'shotfan', displayName: '截图党' },
  ];
  const ids = new Map<string, number>();
  for (const bot of names) {
    let user = findUserByName(bot.username);
    if (!user) {
      const created = createUser(bot.username, password, bot.displayName);
      user = { id: created.id, username: created.username, password_hash: '', created_at: Date.now() };
    }
    ids.set(bot.username, user.id);
  }

  const replies: { user: string; body: string; image: string | null; ago: number }[] = [
    {
      user: 'guidemoth',
      body: '收藏了。多数仓库就是 git clone → npm install → npm run dev，先看 README 最省事。',
      image: '/stickers/game.svg',
      ago: 6 * 24 * 60 * 60 * 1000,
    },
    {
      user: 'cloudplay',
      body: '之前卡在没有 Node，装了 LTS 就通了。Windows 记得装的时候勾上加入 PATH。',
      image: null,
      ago: 5 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000,
    },
    {
      user: 'pixelcat',
      body: '只有 index.html 的静态页，用 npx serve . 就能本地打开，不用搞复杂。',
      image: '/stickers/cool.svg',
      ago: 4 * 24 * 60 * 60 * 1000,
    },
    {
      user: 'nightrun',
      body: '点进聚合站之后一定要再找具体仓库，别对着 Awesome 清单硬 clone。',
      image: null,
      ago: 3 * 24 * 60 * 60 * 1000 + 5 * 60 * 60 * 1000,
    },
    {
      user: 'shotfan',
      body: '报错把终端全文截图发对应游戏吧，写明执行到哪一步，好排查。',
      image: '/stickers/wow.svg',
      ago: 28 * 60 * 60 * 1000,
    },
    {
      user: 'chacha',
      body: 'GitHub 打不开先确认梯子。部署成功也欢迎回帖分享启动命令。',
      image: '/stickers/heart.svg',
      ago: 14 * 60 * 60 * 1000,
    },
  ];

  const insert = db.prepare(
    'INSERT INTO comments (post_id, user_id, body, image, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const like = db.prepare(
    'INSERT OR IGNORE INTO likes (user_id, target_type, target_id, created_at) VALUES (?, ?, ?, ?)',
  );

  for (const reply of replies) {
    const userId = ids.get(reply.user);
    if (!userId) continue;
    const exists = db
      .prepare('SELECT 1 AS ok FROM comments WHERE post_id = ? AND user_id = ? AND body = ?')
      .get(guide.id, userId, reply.body);
    if (exists) continue;
    const createdAt = Math.max(guide.createdAt + 60_000, Date.now() - reply.ago);
    const result = insert.run(guide.id, userId, reply.body, reply.image, createdAt);
    const commentId = Number(result.lastInsertRowid);
    const liker = [...ids.values()].find((id) => id !== userId);
    if (liker) like.run(liker, 'comment', commentId, createdAt + 60_000);
  }

  like.run(ids.get('guidemoth')!, 'post', guide.id, Date.now() - 8 * 60 * 60 * 1000);
  like.run(ids.get('pixelcat')!, 'post', guide.id, Date.now() - 7 * 60 * 60 * 1000);

  db.prepare('INSERT OR IGNORE INTO app_flags (key) VALUES (?)').run('deploy_bot_replies');
}

export function seedDemoSocial(): void {
  const password = 'bot-pass-never-login-9x';
  const ids = new Map<string, number>();

  for (const bot of bots) {
    let user = findUserByName(bot.username);
    if (!user) {
      const created = createUser(bot.username, password, bot.displayName);
      user = { id: created.id, username: created.username, password_hash: '', created_at: Date.now() };
    }
    ids.set(bot.username, user.id);
    db.prepare(`UPDATE users SET bio = ? WHERE id = ? AND (bio IS NULL OR bio = '')`).run(bot.bio, user.id);
    const count = db.prepare('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?').get(user.id) as { n: number };
    if (Number(count.n) === 0) {
      const insert = db.prepare(
        'INSERT INTO posts (bar_slug, user_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)',
      );
      for (const post of bot.posts) {
        insert.run(post.bar, user.id, post.title, post.body, Date.now() - post.ago);
      }
    }
  }

  const done = db.prepare('SELECT 1 AS ok FROM app_flags WHERE key = ?').get('social_demo');
  if (done) return;

  const me = findUserByName('cleber');
  const pixel = ids.get('pixelcat');
  const cloud = ids.get('cloudplay');
  const night = ids.get('nightrun');
  const tea = ids.get('chacha');
  if (me && pixel && cloud && night && tea) {
    followUser(me.id, pixel);
    followUser(me.id, cloud);
    followUser(night, me.id);
    followUser(tea, me.id);
  }
  db.prepare('INSERT OR IGNORE INTO app_flags (key) VALUES (?)').run('social_demo');
}

const extraBots = [
  { username: 'guidemoth', displayName: '攻略菌', bio: '爱写短攻略，卡关可以来问。' },
  { username: 'shotfan', displayName: '截图党', bio: '好看就截，截完就发。' },
];

const hour = 60 * 60 * 1000;
const minute = 60 * 1000;

export function seedCommunityFlavor(): void {
  const done = db.prepare('SELECT 1 AS ok FROM app_flags WHERE key = ?').get('community_flavor');
  if (done) return;
  if (db.prepare('SELECT 1 AS ok FROM posts WHERE title = ?').get('开局截图，这个配置能滚多久')) {
    db.prepare('INSERT OR IGNORE INTO app_flags (key) VALUES (?)').run('community_flavor');
    return;
  }

  db.exec('BEGIN');
  try {
  const password = 'bot-pass-never-login-9x';
  const ids = new Map<string, number>();
  for (const bot of [...bots, ...extraBots]) {
    let user = findUserByName(bot.username);
    if (!user) {
      const created = createUser(bot.username, password, bot.displayName);
      user = { id: created.id, username: created.username, password_hash: '', created_at: Date.now() };
    }
    ids.set(bot.username, user.id);
    if ('bio' in bot) {
      db.prepare(`UPDATE users SET bio = ? WHERE id = ? AND (bio IS NULL OR bio = '')`).run(bot.bio, user.id);
    }
  }

  const pixel = ids.get('pixelcat');
  const cloud = ids.get('cloudplay');
  const night = ids.get('nightrun');
  const tea = ids.get('chacha');
  const guide = ids.get('guidemoth');
  const shot = ids.get('shotfan');
  if (!pixel || !cloud || !night || !tea || !guide || !shot) {
    db.exec('ROLLBACK');
    return;
  }

  const insertPost = db.prepare(
    'INSERT INTO posts (bar_slug, user_id, title, body, image, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const insertReply = db.prepare(
    'INSERT INTO comments (post_id, user_id, body, image, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const insertLike = db.prepare(
    'INSERT OR IGNORE INTO likes (user_id, target_type, target_id, created_at) VALUES (?, ?, ?, ?)',
  );

  function post(
    bar: string,
    author: number,
    title: string,
    body: string,
    image: string | null,
    ago: number,
  ): number {
    return Number(insertPost.run(bar, author, title, body, image, Date.now() - ago).lastInsertRowid);
  }

  function reply(postId: number, author: number, body: string, image: string | null, ago: number): number {
    return Number(insertReply.run(postId, author, body, image, Date.now() - ago).lastInsertRowid);
  }

  function like(userId: number, type: 'post' | 'comment', targetId: number, ago: number): void {
    insertLike.run(userId, type, targetId, Date.now() - ago);
  }

  const p1 = post(
    'pokebonk',
    pixel,
    '开局截图，这个配置能滚多久',
    '刚开一局就碰到这个阵容，清怪特别顺。图是刚过第二片区的画面，有走过类似线的吗？前期该贪输出还是先保命。',
    '/playshots/pokebonk-forest.webp',
    26 * minute,
  );
  reply(p1, cloud, '这个开局我昨天也拿到过，优先拿范围技能，别急着进化。', null, 22 * minute);
  reply(p1, guide, '短攻略：前十分钟只拿回复和溅射，经济怪可以绕。图里这个站位很对，别贴墙。', '/stickers/game.svg', 19 * minute);
  reply(p1, tea, '看起来好爽，我去目录打开试试。', '/stickers/wow.svg', 12 * minute);
  like(cloud, 'post', p1, 20 * minute);
  like(guide, 'post', p1, 18 * minute);
  like(tea, 'post', p1, 11 * minute);

  const p2 = post(
    'pokerogue',
    guide,
    '新手攻略：前期别贪进化',
    `玩了几把总结，卡在前三层的可以按这个走：

1. 速度和回复优先于华丽进化。
2. 范围技能比单体斩杀更稳。
3. 商店先补血，石头可以留到中期。

图是 Wiki 新手攻略里那张 Construction Site 对战，菜单和血条对上了就别重随。`,
    '/playshots/pokerogue-battle.png',
    3 * hour,
  );
  reply(p2, pixel, '按这个打过了第三层，原来我一直在硬刚。', null, 2 * hour + 40 * minute);
  reply(p2, night, '求更新一版打精英的站位，我老是被围。', null, 2 * hour);
  reply(p2, shot, '中期无尽大概长这样，技能栏叠满了。', '/playshots/pokerogue-yt.jpg', 90 * minute);
  reply(p2, cloud, '收藏了，晚上摸鱼就照着练。', '/stickers/cool.svg', 70 * minute);
  like(pixel, 'post', p2, 2 * hour);
  like(night, 'post', p2, 2 * hour);
  like(shot, 'post', p2, 80 * minute);
  like(cloud, 'post', p2, 65 * minute);
  like(tea, 'post', p2, 50 * minute);

  const p3 = post(
    'full-send',
    tea,
    '这圈直接被删了',
    'Amusehall 录的实机：刚出弯 92，直接 LAP DELETED — TRACK LIMITS。Time Trial 这规矩挺严，有人跑过 Newbie 榜吗？',
    '/playshots/full-send.webp',
    55 * minute,
  );
  reply(p3, cloud, '这弯也太夸张了，白跑一圈。', '/stickers/cry.svg', 48 * minute);
  reply(p3, pixel, '网页这版跟手刚好，适合摸鱼。', null, 40 * minute);
  reply(p3, night, '来来来，下一把我先开。', '/stickers/party.svg', 33 * minute);
  like(cloud, 'post', p3, 46 * minute);
  like(pixel, 'post', p3, 38 * minute);

  const p4 = post(
    'pokebonk',
    cloud,
    '升到 2 级怎么选',
    '攻略站实机：Squirtle Survival 升到 Level 2，三选一是 Bubble、X Defense、Water Gun 升级。我拿了溅射，有人觉得该先加防吗？',
    '/playshots/pokebonk-levelup.webp',
    5 * hour,
  );
  reply(p4, shot, '这张升级卡就是我当时拿到的那套。', null, 4 * hour + 40 * minute);
  reply(p4, tea, '这个适合睡前开一会儿，不累。', null, 4 * hour);
  reply(p4, guide, '前期先拿溅射，别急着叠单体。', '/stickers/cool.svg', 3 * hour + 20 * minute);
  like(shot, 'post', p4, 4 * hour);
  like(tea, 'post', p4, 4 * hour);
  like(guide, 'post', p4, 3 * hour);

  const p5 = post(
    'pokebonk',
    night,
    '迷宫卡关求攻略',
    'Survival 一开图就转晕。这张是别人打到 Viridian Forest 的 Zone map，祭坛、浆果和精灵球都标了，出口到底看哪边？',
    '/playshots/pokebonk-map.webp',
    8 * hour,
  );
  reply(p5, guide, '左边是回路，右边贴着石头走能看到标记。别跟着火把绕圈。', null, 7 * hour + 30 * minute);
  reply(p5, pixel, '我卡过一模一样的地方，听攻略菌的，右边对。', '/stickers/smile.svg', 7 * hour);
  reply(p5, shot, '地图上那颗黄针就是我当时站的位置。', null, 6 * hour + 20 * minute);
  reply(p5, tea, '谢谢，今晚再试一次。', '/stickers/heart.svg', 6 * hour);
  like(guide, 'post', p5, 7 * hour);
  like(pixel, 'post', p5, 7 * hour);
  like(shot, 'post', p5, 6 * hour);

  const p6 = post(
    'bash-fighter',
    shot,
    '20 人局截图，这站位能活吗',
    'IndieDB 上那张实机：20 人局打到还剩一排，左边血量和百分比都在。近战贴身两下接跳劈挺稳，被逼到角落就跳后撤。',
    '/playshots/bash-match.png',
    110 * minute,
  );
  reply(p6, tea, '我到不了这，人一挤就慌。', '/stickers/cry.svg', 95 * minute);
  reply(p6, cloud, '节奏是两下戳、一下跳，别连点。', null, 80 * minute);
  reply(p6, pixel, '这个画面好好看，收藏当壁纸了。', '/stickers/wow.svg', 66 * minute);
  like(tea, 'post', p6, 90 * minute);
  like(cloud, 'post', p6, 78 * minute);
  like(pixel, 'post', p6, 64 * minute);
  like(night, 'post', p6, 50 * minute);

  const p7 = post(
    'kanso',
    guide,
    'Kanso 怎么玩才不急',
    '这作节奏很慢，别一上来就铺满。先看资源循环，空着一块往往比填满更赚。图是 Amusehall 录的中盘，工具栏和水、剪、缠都在。',
    '/playshots/kanso-still.webp',
    14 * hour,
  );
  reply(p7, cloud, '原来空着是刻意的，我一直以为自己没玩懂。', null, 13 * hour);
  reply(p7, night, '这个攻略救了，昨晚终于没点到烦。', '/stickers/sleep.svg', 12 * hour);
  reply(p7, shot, '界面真干净，工具都在下面那一排。', null, 11 * hour);
  like(cloud, 'post', p7, 13 * hour);
  like(night, 'post', p7, 12 * hour);
  like(pixel, 'post', p7, 10 * hour);

  const p8 = post(
    'bash-fighter',
    pixel,
    '连招手感分享，附站位图',
    '近战判定比看起来宽松，贴身两下接跳劈挺稳。图是直播服实机 20 人局，左边那列百分比就是常用站位参考。',
    '/playshots/bash-match.png',
    7 * hour + 20 * minute,
  );
  reply(p8, shot, '这张动作很清楚，学到了。', '/stickers/cool.svg', 7 * hour);
  reply(p8, night, '我老是按成冲刺，原来该跳劈。', null, 6 * hour + 30 * minute);
  reply(p8, tea, '看起来过瘾，目录里能直接打开吗？', null, 6 * hour);
  like(shot, 'post', p8, 7 * hour);
  like(night, 'post', p8, 6 * hour);
  like(guide, 'post', p8, 5 * hour);

  const p9 = post(
    'kanso',
    shot,
    '晚上就开这个发呆',
    'Kanso 没什么目标，修剪两下看树自己长。Amusehall 那张中盘就是这种节奏，适合睡前开一会儿。',
    '/playshots/kanso-still.webp',
    20 * hour,
  );
  reply(p9, cloud, '晚上开这个特别解压，不玩任务也行。', null, 19 * hour);
  reply(p9, tea, '盆景那张图好好看，求再来一张夜里场景的。', '/stickers/heart.svg', 18 * hour);
  reply(p9, pixel, '对门那个吧也有人发了升级卡，两个都适合发呆。', null, 17 * hour);
  like(cloud, 'post', p9, 19 * hour);
  like(tea, 'post', p9, 18 * hour);
  like(pixel, 'post', p9, 17 * hour);
  like(night, 'post', p9, 16 * hour);

  const p10 = post(
    'general',
    cloud,
    '本周直接打开就能玩的三款',
    '不想部署的话这几天真常开：PokéBonk、Kanso、FULL SEND。都在目录「直接游玩」里，打开就能点。有别的推荐也可以回。',
    '/playshots/full-send.webp',
    4 * hour + 10 * minute,
  );
  reply(p10, pixel, '加上 PokéBonk，碎片时间刚刚好。', null, 3 * hour + 50 * minute);
  reply(p10, guide, '想看攻略的去对应吧，我刚写了 Rogue 和 Kanso。', '/stickers/game.svg', 3 * hour + 20 * minute);
  reply(p10, tea, 'FULL SEND 我刚发了截图，欢迎来围观。', null, 80 * minute);
  reply(p10, shot, 'Bash 那贴有图，站位稳的来砸。', '/stickers/party.svg', 50 * minute);
  like(pixel, 'post', p10, 3 * hour);
  like(guide, 'post', p10, 3 * hour);
  like(tea, 'post', p10, 70 * minute);

  const existing = db.prepare('SELECT id, title FROM posts WHERE pinned = 0').all() as { id: number; title: string }[];
  const byTitle = new Map(existing.map((row) => [row.title, row.id]));
  const oldRec = byTitle.get('求推荐适合晚上摸鱼的');
  if (oldRec) {
    reply(oldRec, tea, '飞行和斗地主，打开就能玩，不费脑。', null, 30 * minute);
    reply(oldRec, shot, '我推荐小鸟，输了再来一局刚刚好。', '/stickers/smile.svg', 24 * minute);
    reply(oldRec, guide, '想安静就 Kanso，想动手就 Bash Fighter。', null, 16 * minute);
    like(tea, 'post', oldRec, 28 * minute);
    like(shot, 'post', oldRec, 22 * minute);
  }
  const oldFind = byTitle.get('今天又发现一个能直接玩的小游戏');
  if (oldFind) {
    reply(oldFind, night, '哪个？目录里直接游玩那边吗，我去翻翻。', null, 14 * minute);
    reply(oldFind, shot, '给张图我看看是不是我下午那款。', '/stickers/wow.svg', 9 * minute);
    like(night, 'post', oldFind, 13 * minute);
  }
  const oldAvatar = byTitle.get('头像终于能裁了');
  if (oldAvatar) {
    reply(oldAvatar, pixel, '终于齐了，我刚换完。', '/stickers/smile.svg', 90 * minute);
    reply(oldAvatar, cloud, '拖一拖就对齐了，这个改动舒服。', null, 70 * minute);
  }
  const oldBits = byTitle.get('求一个适合碎片时间的');
  if (oldBits) {
    reply(oldBits, tea, '斗地主一局不长，排队能打完。', null, 2 * hour + 10 * minute);
    reply(oldBits, shot, 'Bash Fighter 输了马上重来，截图我发在那个吧了。', null, 2 * hour);
    like(tea, 'post', oldBits, 2 * hour);
  }

  db.prepare('INSERT OR IGNORE INTO app_flags (key) VALUES (?)').run('community_flavor');
  db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
