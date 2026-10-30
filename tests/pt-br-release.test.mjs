import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const corrections = json('lib/localization/pt-br-release-overrides.json');
const sourceKeys = new Set(
  ['source-ui', 'source-server', 'source-curriculum', 'complete-source', 'extension-source']
    .flatMap(name => {
      const source = json('lib/localization/' + name + '.json');
      return Array.isArray(source) ? source : Object.values(source);
    })
);
// Catalogs can also contain recently authored public copy not yet in the historical inventories.
for (const name of ['pt-ui', 'pt-server', 'pt-curriculum', 'pt-complete', 'pt-extension']) {
  for (const key of Object.keys(json('lib/localization/' + name + '.json'))) sourceKeys.add(key);
}
const tokens = value => (value.match(/\{[A-Za-z_0-9]+\}/g) ?? []).sort();

test('pt-BR corrections cover authored copy without changing placeholders or identifiers', () => {
  assert.ok(Object.keys(corrections).length >= 40);
  for (const [source, target] of Object.entries(corrections)) {
    assert.ok(sourceKeys.has(source), 'unknown source text: ' + source);
    assert.ok(typeof target === 'string' && target.trim(), 'empty pt-BR text: ' + source);
    assert.notEqual(source, target, 'untranslated Spanish: ' + source);
    assert.deepEqual(tokens(target), tokens(source), 'changed placeholder: ' + source);
    assert.deepEqual(target.match(/\b\d+\b/g) ?? [], source.match(/\b\d+\b/g) ?? [], 'changed number: ' + source);
    for (const literal of source.match(/`[^`]*`|\bcan_[a-z_]+\b/g) ?? []) {
      assert.ok(target.includes(literal), 'changed literal ' + literal);
    }
    if (source.startsWith('SELECT ')) {
      assert.equal(target.split(';')[0], source.split(';')[0], 'SQL example changed');
    }
  }
});

test('pt-BR corrections are merged last in server, curriculum and scoped client delivery', () => {
  const server = read('lib/localization/server.ts');
  const sections = read('scripts/localization-sections.mjs');
  const name = 'pt-br-release-overrides.json';
  assert.ok(server.includes(name));
  assert.ok(sections.includes(name));
  assert.match(server, /locale === 'pt' \? \(await import\('\.\/pt-br-release-overrides\.json'\)\)/);
  assert.match(sections, /if\(locale==='pt'\)Object\.assign\(full,/);
});

test('Portuguese is no longer tagged beta; English and French remain beta', () => {
  const selector = read('app/components/localization/language-selector.tsx');
  assert.doesNotMatch(selector, /Tradução beta/);
  assert.match(selector, /value==='en'\|\|value==='fr'\?' \(beta\)'/);
  assert.match(selector, /\(locale==='en'\|\|locale==='fr'\)\&\&<small/);
  assert.match(selector, /pt: \{ label: 'Idioma'/);
});
