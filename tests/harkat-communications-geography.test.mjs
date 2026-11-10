import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 countryFromApolloValue,defaultHarkatMailLanguage,chooseHarkatGeoRecipients,
 HARKAT_MAIL_LANGUAGES,isHarkatCountryCode,harkatCountryOptions
} from '../lib/harkat/communications-geography.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Country/language defaults use Garciloga ES EN PT FR with English fallback',()=>{
 assert.deepEqual(HARKAT_MAIL_LANGUAGES,['es','en','pt','fr']);
 assert.equal(defaultHarkatMailLanguage('MX'),'es');
 assert.equal(defaultHarkatMailLanguage('ES'),'es');
 assert.equal(defaultHarkatMailLanguage('BR'),'pt');
 assert.equal(defaultHarkatMailLanguage('FR'),'fr');
 assert.equal(defaultHarkatMailLanguage('DE'),'en');
 assert.equal(defaultHarkatMailLanguage('JP'),'en');
 assert.equal(defaultHarkatMailLanguage('CA'),'en');
 assert.equal(defaultHarkatMailLanguage('BE'),'en');
 assert.equal(isHarkatCountryCode('MX'),true);
 assert.equal(isHarkatCountryCode('ZZ'),false);
 assert.ok(harkatCountryOptions().some(c=>c.code==='MX'&&c.name));
});
test('Apollo country parser never guesses from email, domain or unsupported labels',()=>{
 assert.equal(countryFromApolloValue('Mexico'),'MX');
 assert.equal(countryFromApolloValue('México'),'MX');
 assert.equal(countryFromApolloValue('United States'),'US');
 assert.equal(countryFromApolloValue('Brazil'),'BR');
 assert.equal(countryFromApolloValue('Deutschland'),'DE');
 assert.equal(countryFromApolloValue('mail@example.mx'),null);
 assert.equal(countryFromApolloValue('Unknown planet'),null);
 assert.equal(countryFromApolloValue(undefined),null);
});
test('Country-specific segment excludes foreign and unidentified accounts, regardless of contact email TLD',()=>{
 const candidates=[
  {account_id:'a',email:'a@example.com'},
  {account_id:'b',email:'b@empresa.mx'},
  {account_id:'c',email:'c@de.com'},
  {account_id:'d',email:'d@example.com'}
 ];
 const geos=[
  {account_id:'a',country_code:'MX',locale:'es',source:'manual'},
  {account_id:'b',country_code:'US',locale:'en',source:'apollo'},
  {account_id:'c',country_code:'DE',locale:'en',source:'manual'}
 ];
 const mx=chooseHarkatGeoRecipients(candidates,geos,'es','MX',100);
 assert.deepEqual(mx.map(x=>x.account_id),['a']);
 const en=chooseHarkatGeoRecipients(candidates,geos,'en',null,100);
 assert.deepEqual(en.map(x=>x.account_id),['b','c']);
 assert.ok(en.every(x=>x.locale==='en'));
});
test('Owner-only geography table has durable source metadata and RLS',()=>{
 const sql=read('supabase/migrations/20261110213000_harkat_communication_geography_languages.sql');
 assert.match(sql,/create table if not exists public.harkat_communication_account_locales/);
 assert.match(sql,/create table if not exists public.harkat_communication_geo_audit/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/role='owner' and status='active'/);
 assert.match(sql,/where excluded.source='manual' or public.harkat_communication_account_locales.source<>'manual'/);
 assert.match(sql,/v_campaign.target_locale is null/);
 assert.match(sql,/g.locale=v_campaign.target_locale/);
 assert.match(sql,/r.country_code=g.country_code/);
 assert.match(sql,/revoke all on function public.harkat_set_account_communication_geo/);
 const route=read('app/api/admin/crm/comunicaciones/idiomas/route.ts');
 assert.match(route,/staff.profile.role!=='owner'/);
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/consumeRateLimit/);
});
test('Campaign language and country are explicit at creation and revalidated before sending',()=>{
 const endpoint=read('app/api/admin/crm/comunicaciones/route.ts');
 const prepare=read('app/api/admin/crm/comunicaciones/preparar/route.ts');
 const geography=read('lib/harkat/communications-audience-server.ts');
 const editor=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(endpoint,/isHarkatMailLanguage\(targetLocale\)/);
 assert.match(endpoint,/target_locale:targetLocale,target_country_code:targetCountry/);
 assert.match(prepare,/isHarkatMailLanguage\(draft.target_locale\)/);
 assert.match(prepare,/country_code:c.country_code,locale:c.locale/);
 assert.match(geography,/chooseHarkatGeoRecipients/);
 assert.match(editor,/name="target_locale"/);
 assert.match(editor,/name="target_country_code"/);
});
test('Apollo sync accepts only explicit company country and never overwrites manual edits',()=>{
 const source=read('lib/nara/sales/apollo-sync-server.ts');
 assert.match(source,/providerAccountCountry/);
 assert.match(source,/countryFromApolloValue/);
 assert.match(source,/p_source:'apollo'/);
 assert.doesNotMatch(source,/email\.split\('@'\)|\.endsWith\('\.mx'\)/);
});
