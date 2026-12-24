import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLATFORM_VALUE,dashboardValue} from '../lib/platform-value.ts';
const orgA='/teams/11111111-1111-4111-8111-111111111111';
const orgB='/teams/22222222-2222-4222-8222-222222222222';
const locales=['es','en','pt','fr'];

test('public benefits have complete multilingual copy and public destinations',()=>{
 const destinations=PLATFORM_VALUE.es.items.map(x=>x.href);
 for(const locale of locales){
  const copy=PLATFORM_VALUE[locale];
  assert.equal(copy.items.length,6);
  for(const text of [copy.title,copy.intro,copy.note,copy.action,...copy.items.flatMap(x=>[x.title,x.detail,x.value])])assert.ok(text.trim().length>5);
  assert.deepEqual(copy.items.map(x=>x.href),destinations);
  for(const href of destinations)assert.ok(['/', '/programas','/como-funciona','/ruta','/companies'].includes(href.split('#')[0]));
  assert.doesNotMatch(JSON.stringify(copy),/\/admin|\/internal|positions-qa|\/prisma-evolution\/qa|72 cap|576|612/);
 }
 const published=JSON.parse(readFileSync(new URL('../lib/position-curricula/published.json',import.meta.url),'utf8'));
 assert.equal(published.length,9,'Review multilingual copy when the public program catalog changes');
});

test('team guidance rejects missing, malformed and unscoped paths',()=>{
 for(const view of ['manager','company'])for(const base of ['', '/teams','/teams/123','/teams/../admin',orgA+'/../'+orgB,orgA+'?other=1','https://example.com'+orgA])assert.equal(dashboardValue(view,'es',base),null);
});

test('independent team requests keep their organization scope',()=>{
 for(const view of ['manager','company'])for(const locale of locales){
  const a=dashboardValue(view,locale,orgA),b=dashboardValue(view,locale,orgB);
  assert.equal(a.items.length,3);
  for(const item of a.items){assert.ok(item.href.startsWith(orgA+'/'));assert.ok(!item.href.includes(orgB));}
  for(const item of b.items){assert.ok(item.href.startsWith(orgB+'/'));assert.ok(!item.href.includes(orgA));}
 }
});

test('personal guidance does not expose team or operational navigation',()=>{
 for(const locale of locales){
  const personal=dashboardValue('personal',locale,orgA);
  assert.deepEqual(personal.items.map(x=>x.href),['/programas','/suite-desarrollo','/analytics']);
 }
});

test('platform guidance excludes owner-only finance and learner records',()=>{
 for(const locale of locales)assert.deepEqual(dashboardValue('platform',locale).items.map(x=>x.href),['/admin/clients','/admin/crm','/overview']);
});

