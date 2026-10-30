import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {messageSection} from '../lib/localization/section.ts';

const subroutes=['academia','capitulos','conversaciones','experiencia','gestion','laboratorio','misiones','studio','temporadas'];
const sectionNames=['prisma',...subroutes.map(s=>'prisma-'+s)];
const api=readFileSync('app/api/localization/section/route.ts','utf8');
const generator=readFileSync('scripts/localization-sections.mjs','utf8');

test('each Prisma subroute has a bounded language catalog and the endpoint accepts it',()=>{
 assert.equal(messageSection('/detroid'),'prisma');
 assert.equal(messageSection('/p0/upgrade'),'prisma');
 assert.match(generator,/prisma:\['app\/detroid\/page\.tsx','app\/p0'\]/);
 for(const s of subroutes){
  assert.equal(messageSection('/detroid/'+s),'prisma-'+s);
  assert.equal(messageSection('/detroid/'+s+'/details'),'prisma-'+s);
  assert.ok(api.includes("'prisma-"+s+"'"),s+' section missing from bounded API');
  if(s==='gestion'){
   assert.ok(generator.includes("'prisma-gestion':['app/components/detroid/management-workbench.tsx','app/detroid/gestion/error.tsx']"));
  }else assert.ok(generator.includes("'prisma-"+s+"':['app/detroid/"+s+"']"),s+' scan missing');
 }
});

test('all generated Prisma catalogs remain below 230 KB without dropping a locale',()=>{
 const budgets=JSON.parse(readFileSync('docs/localization-section-sizes.json','utf8'));
 for(const locale of ['en','pt','fr']){
  for(const section of sectionNames){
   const file='lib/localization/sections/'+locale+'-'+section+'.json';
   assert.ok(existsSync(file),file+' not generated');
   const dict=JSON.parse(readFileSync(file,'utf8'));
   const bytes=Buffer.byteLength(JSON.stringify(dict));
   assert.ok(bytes>0&&bytes<=230000,file+' '+bytes);
   assert.equal(bytes,budgets[locale][section],file+' budget evidence mismatch');
  }
 }
});
