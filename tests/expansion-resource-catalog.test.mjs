import test from 'node:test';
import assert from 'node:assert/strict';
import {RESOURCE_INDEX, RESOURCE_LOCALES, RESOURCE_GROUPS, searchResources} from '../lib/expansion/resource-catalog.mjs';

test('index destinations and ids are unique, local, and free of private URL parameters', () => {
  assert.equal(new Set(RESOURCE_INDEX.map(x=>x.id)).size, RESOURCE_INDEX.length);
  assert.equal(new Set(RESOURCE_INDEX.map(x=>x.href)).size, RESOURCE_INDEX.length);
  for (const item of RESOURCE_INDEX) {
    assert.match(item.href, /^\/[a-z-]+(?:\/[a-z-]+)*$/);
    assert.ok(RESOURCE_GROUPS.includes(item.group));
    assert.ok(['public','session','conditional','plan','optin'].includes(item.access));
  }
});
test('all entries have nonempty content in four supported languages', () => {
  for (const item of RESOURCE_INDEX) for (const locale of RESOURCE_LOCALES) {
    const value = item.i18n[locale];
    assert.equal(value.length, 2);
    assert.ok(value.every(text => typeof text === 'string' && text.length > 5));
  }
});
test('accent-insensitive multilingual search of catalog metadata', () => {
  assert.deepEqual(searchResources({q:'empleabilidad',locale:'es'}).map(x=>x.id), ['employment']);
  assert.deepEqual(searchResources({q:'employabilite',locale:'fr'}).map(x=>x.id), ['employment']);
  assert.deepEqual(searchResources({q:'curriculo',locale:'pt'}).map(x=>x.id), ['employment']);
  assert.deepEqual(searchResources({q:'privacy',locale:'en'}).map(x=>x.id), ['help']);
});
test('category filtering intersects query and does not reveal unrelated entries', () => {
  assert.equal(searchResources({group:'collaborate'}).length, 2);
  assert.deepEqual(searchResources({group:'support',q:'carrera'}), []);
  assert.equal(searchResources({group:'career'}).length, 3);
});
test('non-text queries, unsupported groups and locales fail closed to safe defaults', () => {
  assert.deepEqual(searchResources({q:{private:'secret'},group:'bogus',locale:'xx'}), searchResources());
  assert.equal(searchResources({q:'not-a-real-resource'}).length, 0);
  assert.equal(searchResources({q:'x'.repeat(10000)}).length, 0);
});
test('index is static and contains no company/person identifiers or paid providers', () => {
  const data=JSON.stringify(RESOURCE_INDEX).toLowerCase();
  for(const sensitive of ['organization_id','user_id','stripe','openai_api_key','supabase_secret']) {
    assert.equal(data.includes(sensitive),false);
  }
});
