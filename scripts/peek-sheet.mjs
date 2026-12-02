import fs from 'node:fs';

const base = process.env.TEMP + '/pokebonk-sheet-180/unzipped/xl';
const sheet = fs.readFileSync(`${base}/worksheets/sheet1.xml`, 'utf8');
const sharedPath = `${base}/sharedStrings.xml`;
const shared = fs.existsSync(sharedPath) ? fs.readFileSync(sharedPath, 'utf8') : '';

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

const strings = [...shared.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
  decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
);

function cellValue(cellXml) {
  const ref = cellXml.match(/r="([A-Z]+)\d+"/)?.[1];
  const type = cellXml.match(/t="([^"]+)"/)?.[1];
  if (type === 's') {
    const idx = Number(cellXml.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? -1);
    return [ref, strings[idx] ?? ''];
  }
  const inline = cellXml.match(/<is>([\s\S]*?)<\/is>/);
  if (inline) {
    const text = [...inline[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('');
    return [ref, decode(text)];
  }
  const num = cellXml.match(/<v>([\s\S]*?)<\/v>/)?.[1];
  return [ref, decode((num ?? '').trim())];
}

const rows = [];
for (const match of sheet.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
  const cells = {};
  for (const cell of match[2].matchAll(/<c [^>]*\/>|<c [^>]*>[\s\S]*?<\/c>/g)) {
    const [ref, value] = cellValue(cell[0]);
    if (ref) cells[ref] = value;
  }
  rows.push({ r: Number(match[1]), cells });
}

console.log('rows', rows.length, 'shared', strings.length);
for (const row of rows.slice(0, 8)) {
  console.log(row.r, JSON.stringify(row.cells));
}
console.log('--- last ---');
for (const row of rows.slice(-3)) {
  console.log(row.r, JSON.stringify(row.cells));
}
