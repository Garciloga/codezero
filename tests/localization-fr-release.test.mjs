import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { translator } from '../lib/localization/shared.ts';
import { isLocaleBeta, RELEASED_LOCALES, visibleLocale } from '../lib/localization/release-policy.ts';

const read = name => JSON.parse(fs.readFileSync(new URL('../lib/localization/' + name + '.json', import.meta.url), 'utf8'));
const corrections = read('fr-quality-corrections');
const catalogs = ['ui', 'server', 'curriculum', 'home', 'technical', 'client-extension', 'social', 'mixed', 'suggestions', 'complete', 'extension'].map(kind => read('fr-' + kind));
const sourceKeys = new Set(catalogs.flatMap(catalog => Object.keys(catalog)));
const placeholders = value => (value.match(/\{[\w]+\}/g) ?? []).sort();

test('French editorial corrections cover actual catalog entries and preserve interpolation contracts', () => {
  assert.ok(Object.keys(corrections).length >= 60);
  for (const [source, translation] of Object.entries(corrections)) {
    assert.ok(sourceKeys.has(source), 'obsolete French correction: ' + source);
    assert.ok(translation.trim(), 'empty French translation: ' + source);
    assert.notEqual(source, translation, 'untranslated French correction: ' + source);
    assert.deepEqual(placeholders(source), placeholders(translation), 'placeholder mismatch: ' + source);
  }
});

test('Only Spanish and English are public while French catalogs retain their review gates', () => {
  assert.deepEqual([...RELEASED_LOCALES], ['es', 'en']);
  assert.equal(isLocaleBeta('es'), false);
  assert.equal(isLocaleBeta('fr'), true);
  assert.equal(visibleLocale('fr'), 'es');
  assert.equal(isLocaleBeta('en'), false);
  assert.equal(isLocaleBeta('pt'), true);
  assert.equal(visibleLocale('pt'), 'es');
  const selector = fs.readFileSync(new URL('../app/components/localization/language-selector.tsx', import.meta.url), 'utf8');
  assert.match(selector, /isLocaleBeta\(value\)/);
  assert.match(selector, /isLocaleBeta\(locale\)/);
  const server = fs.readFileSync(new URL('../lib/localization/server.ts', import.meta.url), 'utf8');
  assert.match(server, /fr-quality-corrections\.json/);
  assert.match(server, /locale === 'fr' \? frenchQuality : \{\}/);
});

test('French correction layer is applied after generic catalogs and preserves code literals', () => {
  const t = translator(Object.assign({}, ...catalogs, corrections));
  assert.equal(t('Definir problema, usuario objetivo y criterio de éxito verificable'), 'Définir le problème, l’utilisateur cible et un critère de réussite vérifiable');
  assert.equal(t('Visualização compacta'), 'Affichage compact');
  assert.equal(t('A cópia das questões está desativada.'), 'La copie des questions est désactivée.');
  const sql = t("SELECT nombre FROM cuentas ___ estado = 'activo'; Completa la palabra que filtra filas.");
  assert.ok(sql.startsWith("SELECT nombre FROM cuentas ___ estado = 'activo';"));
  assert.match(sql, /Complétez le mot/);
  const python = t('activos = [True, False, True] print(sum(activos)) ¿Qué número se imprime?');
  assert.ok(python.startsWith('activos = [True, False, True] print(sum(activos))'));
  assert.match(python, /Quel nombre/);
});
