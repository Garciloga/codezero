import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RELEASED_LOCALES, visibleLocale } from '../lib/localization/release-policy.ts';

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
  assert.ok(Object.keys(corrections).length >= 430);
  for (const [source, target] of Object.entries(corrections)) {
    assert.ok(sourceKeys.has(source), 'unknown source text: ' + source);
    assert.ok(typeof target === 'string' && target.trim(), 'empty pt-BR text: ' + source);
    assert.notEqual(source, target, 'untranslated Spanish: ' + source);
    assert.deepEqual(tokens(target), tokens(source), 'changed placeholder: ' + source);
    assert.equal(target.split('|').length, source.split('|').length, 'changed options or columns: ' + source);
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

test('Only Spanish and English are selectable while Portuguese and French catalogs are preserved', () => {
  const selector = read('app/components/localization/language-selector.tsx');
  assert.doesNotMatch(selector, /Tradução beta/);
  assert.match(selector, /isLocaleBeta\(value\)/);
  assert.match(selector, /isLocaleBeta\(locale\)/);
  assert.deepEqual([...RELEASED_LOCALES], ['es', 'en']);
  assert.match(selector, /RELEASED_LOCALES\.map/);
  assert.equal(visibleLocale('pt'), 'es');
  assert.equal(visibleLocale('fr'), 'es');
  assert.match(selector, /pt: \{ label: 'Idioma'/);
});

test('critical pt-BR messages keep denials, evidence requirements and privacy boundaries', () => {
  const pairs = [
    ['Observaciones semanales; no demuestran causalidad', /não demonstram causalidade/],
    ['Borrador con todos los campos. Falta revisar su calidad y consistencia con la rúbrica; no se ha aprobado una evaluación.', /nenhuma avaliação foi aprovada/],
    ['Aún no perteneces a una organización.', /ainda não faz parte/],
    ['Exámenes incluidos dentro de la cuota del plan. Diplomas y certificados sin cargo adicional al aprobar el contenido al que tengas acceso.', /sem cobrança adicional/],
    ['Empresa | puesto | fecha | enlace | ajuste con evidencia | etapa | siguiente acción | fecha de seguimiento. Registra la fuente de cada dato; no guardes credenciales ni información privada de entrevistadores.', /não armazene credenciais/],
    ['Diseña un experimento hipotético de onboarding de Faro; no modifiques sus hechos canónicos ni presentes el resultado esperado como observado.', /não altere seus fatos canônicos nem apresente o resultado esperado/]
  ];
  for (const [source,pattern] of pairs) assert.match(corrections[source],pattern,source);
});

test('all 84 real-world assessment prompts render as pt-BR', () => {
  const curriculum = json('lib/localization/pt-curriculum.json');
  const sourcePattern = /^En una situación real relacionada con "[^"]+", ¿qué enfoque demuestra mejor comprensión profesional\?$/;
  const keys = Object.keys(curriculum).filter(key => sourcePattern.test(key));
  assert.equal(keys.length, 84);
  for (const key of keys) {
    assert.match(corrections[key], /^Em uma situação real relacionada a "/);
    assert.match(corrections[key], /qual abordagem demonstra melhor compreensão profissional\?$/);
  }
});
