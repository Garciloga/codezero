import test from 'node:test';
import assert from 'node:assert/strict';
import {indexNavigation, searchNavigation} from '../lib/navigation-search.mjs';

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
const legacy = (groups, query) => groups.flatMap(g => g.items.filter(item => item.length >= 2)
  .map(([label, href]) => ({label, href, category: g.title})))
  .filter(item => !query.trim() || normalize(item.label + ' ' + item.category).includes(normalize(query.trim())))
  .slice(0, 10);
const visible = results => results.map(({label, href, category}) => ({label, href, category}));

test('indexed search preserves menu order, accents, categories, duplicates and ten-result limit', () => {
  const groups = [{title: 'Formación', items: [[], ['incomplete'], ...Array.from({length: 40}, (_, i) => [`Acción ${i}`, `/learn/${i}`])]},
    {title: 'Equipos', items: [['Acción 1', '/teams/1']]}];
  const index = indexNavigation(groups);
  for (const query of ['', '  ', 'ACCION', 'formacion', 'equipos', '39', 'missing']) {
    assert.deepEqual(visible(searchNavigation(index, query)), legacy(groups, query));
  }
});

test('rebuilding the index after an account/menu change exposes only its supplied destinations', () => {
  const first = indexNavigation([{title: 'A', items: [['Private A', '/a']]}]);
  const second = indexNavigation([{title: 'B', items: [['Private B', '/b']]}]);
  assert.equal(searchNavigation(second, 'Private A').length, 0);
  assert.equal(searchNavigation(first, 'Private B').length, 0);
});

test('a broad search stops inspecting entries when the visible result limit is filled', () => {
  const index = indexNavigation([{title: 'Menu', items: Array.from({length: 10}, (_, i) => ['Match', `/${i}`])}]);
  index.push({get searchText() { throw Error('unnecessary scan'); }});
  assert.equal(searchNavigation(index, 'match').length, 10);
});
