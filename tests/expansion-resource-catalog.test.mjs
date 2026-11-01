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
  assert.equal(searchResources({group:'career'}).length, 5);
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
test('5.1/5.2: center is in the menu and collaboration rules exist in every locale', async () => {
  // Assert actual workspace menu behaviour. The navigation source moved from
  // vivo-shell.tsx to navigation-workspaces.ts; test each authorized role.
  const { navigationForWorkspace } = await import('../lib/navigation-workspaces.ts');
  const base = {organizationId:'11111111-1111-4111-8111-111111111111',
   role:'owner',operatorRole:'owner',canViewTeams:true,
   courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,
   ecosystem:true,roleTraining:true,prisma:true,prismaExperience:true,
   prismaAcademy:true,advanced:true};
  for(const workspace of ['personal','team','company','platform']){
   const links = navigationForWorkspace(base,workspace).flatMap(g=>g.items).map(i=>i[1]);
   assert.equal(links.filter(href=>href==='/resources').length,1,workspace);
  }
  const { COLLABORATION_RULES } = await import('../lib/expansion/resource-catalog.mjs');
  for (const k of ['community', 'mentoring']) for (const l of ['es', 'en', 'pt', 'fr']) assert.ok(COLLABORATION_RULES[k][l].length > 20, k + l);
});
