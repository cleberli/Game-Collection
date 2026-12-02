import fs from 'node:fs';

const sheet = fs.readFileSync(`${process.env.TEMP}/pokebonk-sheet-180/unzipped/xl/worksheets/sheet2.xml`, 'utf8');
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
for (const match of sheet.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
  const cells = {};
  for (const cell of match[2].matchAll(/<c [^>]*\/>|<c [^>]*>[\s\S]*?<\/c>/g)) {
    const ref = cell[0].match(/r="([A-Z]+)\d+"/)?.[1];
    const inline = cell[0].match(/<t[^>]*>([\s\S]*?)<\/t>/);
    const num = cell[0].match(/<v>([\s\S]*?)<\/v>/);
    if (ref) cells[ref] = decode((inline?.[1] ?? num?.[1] ?? '').trim());
  }
  console.log(match[1], JSON.stringify(cells));
}
