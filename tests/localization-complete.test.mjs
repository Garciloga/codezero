import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {translator} from '../lib/localization/shared.ts';
const read=name=>JSON.parse(fs.readFileSync(`lib/localization/${name}.json`,'utf8'));
const sources=read('complete-source');
for(const locale of ['en','pt','fr']) {
 test(`${locale}: remaining UI catalog preserves variables, numbers, choices and import examples`,()=>{
  const dictionary=read(`${locale}-complete`);
  assert.equal(new Set(sources).size,sources.length);
  assert.equal(Object.keys(dictionary).length,sources.length);
  const tokens=text=>text.match(/\{[A-Za-z_0-9]+\}|\b\d+(?:[.,:/–-]\d+)*\b/g)??[];
  for(const source of sources){
   const translated=dictionary[source];
   assert.ok(translated?.trim(),source);
   assert.deepEqual(tokens(translated),tokens(source),source);
   assert.equal(translated.split('|').length,source.split('|').length,source);
   assert.doesNotMatch(translated,/ZXQ\d|&\s*#\s*\d/);
   for(const literal of source.match(/`[^`]*`|\bcan_[a-z_]+\b/g)??[])assert.ok(translated.includes(literal),literal);
   if(source.split(';').length>=10)assert.equal(translated.split(';').length,source.split(';').length,source);
   if(/^[\w.+-]+@[\w.-]+\.[A-Za-z]+;/.test(source))assert.equal(translated,source);
  }
 });
 test(`${locale}: finance and licensing use reviewed terminology and preserve caller values`,()=>{
  const dictionary=read(`${locale}-complete`),t=translator(dictionary);
  assert.equal(t('Asientos sin usar'),{en:'Unused seats',pt:'Licenças não utilizadas',fr:'Licences inutilisées'}[locale]);
  assert.notEqual(t('Guardar comprobante'),'Guardar comprobante');
  const permission=sources.find(x=>x.startsWith('No. can_view'));
  assert.match(t(permission),new RegExp('^'+{en:'No',pt:'Não',fr:'Non'}[locale]+'\\.'));
  assert.ok(t(permission).includes('can_assign_courses'));
 });
}
