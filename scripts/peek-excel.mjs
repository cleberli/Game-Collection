import fs from 'node:fs';

const sheetPath =
  process.argv[2] ||
  `${process.env.TEMP}/pokebonk-sheet-180/unzipped/xl/worksheets/sheet1.xml`;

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

const xml = fs.readFileSync(sheetPath, 'utf8');
const want = process.argv.slice(3);
const rows = parseRows(xml).filter((row) => row.r >= 5 && row.cells.B && row.cells.C && Number.isFinite(Number(row.cells.A)));

if (want.length) {
  for (const row of rows) {
    if (want.some((w) => row.cells.B.toLowerCase().includes(w.toLowerCase()))) {
      console.log(`${row.cells.A}\t${row.cells.B}\t${row.cells.C}`);
    }
  }
} else {
  console.log('rows', rows.length);
  for (const row of rows.slice(0, 5)) {
    console.log(`${row.cells.A}\t${row.cells.B}\t${row.cells.C}`);
  }
  const hosts = new Map();
  for (const row of rows) {
    try {
      const host = new URL(row.cells.C).hostname.replace(/^www\./, '');
      hosts.set(host, (hosts.get(host) || 0) + 1);
    } catch {}
  }
  console.log('top hosts');
  [...hosts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([h, n]) => console.log(n, h));
}
