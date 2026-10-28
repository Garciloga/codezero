import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const components=['app/components/orbit-heatmap.tsx','app/components/orbit-mobility.tsx'];
const keys=[...new Set(components.flatMap(path=>[...read(path).matchAll(/\bt\('([^']+)'\)/g)].map(match=>match[1])))];
const languages=['en','pt','fr'];

test('mobile analytics translate all authored client labels in EN, PT and FR',()=>{
 assert.ok(keys.length>=40,'all interactive and accessible controls remain in scope');
 for(const path of components){
  assert.match(read(path),/useLanguage/,'interactive UI must consume the real language provider');
 }
 const loader=read('lib/localization/server.ts');
 for(const locale of languages){
  const path='lib/localization/'+locale+'-client-extension.json';
  const dict=JSON.parse(read(path));
  assert.ok(loader.includes("'./"+locale+"-client-extension.json'"),'client messages must be loaded');
  for(const key of keys){
   assert.ok(Object.hasOwn(dict,key),locale+': missing '+key);
   assert.equal(typeof dict[key],'string',locale+': non-string '+key);
   assert.ok(dict[key].trim().length>0,locale+': empty '+key);
   const sourceTokens=[...key.matchAll(/\{\d+\}/g)].map(x=>x[0]).sort();
   const translatedTokens=[...dict[key].matchAll(/\{\d+\}/g)].map(x=>x[0]).sort();
   assert.deepEqual(translatedTokens,sourceTokens,locale+': translated placeholder mismatch: '+key);
  }
 }
});
test('localized personal labels never translate or reinterpret private evidence',()=>{
 const heat=read(components[0]),mob=read(components[1]);
 assert.match(heat,/\{c\.name\}/,'skill names are the user's authorized record');
 assert.match(mob,/\{c\.name\}/,'comparison uses the authorized skills');
 assert.match(heat,/level:\s*number\|null/,'missing level remains explicit');
 assert.match(mob,/destinationMobility\(cells,destination\.expected,data!==null\)/);
 assert.match(mob,/\{c\.gap===null|\{gap\(c\.gap\)\}/);
 assert.doesNotMatch(heat,/fetch\(|\.rpc\(|createAdminSupabase/);
 assert.doesNotMatch(mob,/fetch\(|\.rpc\(|createAdminSupabase/);
});
