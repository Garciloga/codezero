import { readFileSync } from 'node:fs';

// Technical consistency only. This does not certify native-language quality.
function csv(source) {
  const rows = []; let row = [], field = '', quoted = false;
  source = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && !field) quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); if (row.some(Boolean)) rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (quoted) throw Error('Unclosed CSV field');
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const rows = csv(readFileSync('docs/garciloga30/TRANSLATION_REVIEW.csv', 'utf8'));
const header = rows.shift();
if (header?.join('|') !== 'ES|EN|PT|FR|Revisado EN|Revisado PT|Revisado FR|Archivo') throw Error('Unexpected review columns');
const sources = new Set();
for (const row of rows) {
  if (row.length !== header.length || !row[0] || !row[7] || sources.has(row[0])) throw Error('Invalid or duplicate review row');
  sources.add(row[0]);
}
if (!rows.length) throw Error('Empty review inventory');
const order = ['ui', 'home', 'server', 'curriculum', 'extension', 'social', 'mixed', 'suggestions', 'technical', 'client-extension', 'complete'];
const placeholders = text => JSON.stringify((text.match(/\{\d+\}/g) ?? []).sort());
const problems = [];
for (const [index, locale] of ['en', 'pt', 'fr'].entries()) {
  const messages = Object.assign({}, ...order.map(kind => JSON.parse(readFileSync(`lib/localization/${locale}-${kind}.json`, 'utf8'))));
  for (const row of rows) {
    const source = row[0], translation = row[index + 1];
    if (!translation.trim() || messages[source] !== translation) problems.push({ locale, source, reason: 'catalog-review-mismatch' });
    if (placeholders(source) !== placeholders(translation)) problems.push({ locale, source, reason: 'placeholder-mismatch' });
  }
}
console.log(JSON.stringify({ status: problems.length ? 'blocked' : 'technical-pass', sourceTexts: rows.length,
  translationsChecked: rows.length * 3, nativeEditorialAccepted: false, problems }, null, 2));
process.exitCode = problems.length ? 1 : 0;
