import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {translator} from '../lib/localization/shared.ts';
const source=JSON.parse(readFileSync(new URL('../lib/skills-intelligence/experience-i18n.json',import.meta.url),'utf8'));
test('all language packs have matching nonempty keys',()=>{
 const names=Object.keys(source.en);
 assert.ok(names.length>=85);
 assert.deepEqual([...('Área para explorar: {0}').matchAll(/\{\d+\}/g)].map(m=>m[0]),['{0}']);
 for(const lang of ['en','pt','fr'])for(const key of names){
  assert.equal(typeof source[lang][key],'string',lang+': '+key);
  assert.ok(source[lang][key].trim(),lang+': '+key);
 }
});
test('language packs preserve interpolation placeholders',()=>{
 for(const [lang,pack] of Object.entries(source))for(const [from,to] of Object.entries(pack)){
  const tokens=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join(',');
  assert.equal(tokens(from),tokens(to),lang+': '+from);
 }
});
test('translated experience preserves brand and maps core customer journey',()=>{
 for(const lang of ['en','pt','fr']){
  const t=translator(source[lang]);
  assert.notEqual(t('Encuentra tu primer paso'),'Encuentra tu primer paso');
  assert.match(t('Explora Garciloga · Experiencia conceptual'),/Garciloga/);
  assert.notEqual(t('Las decisiones se conectan'),'Las decisiones se conectan');
 }
});
