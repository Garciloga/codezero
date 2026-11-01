import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {scanNextPages,buildInventory} from '../scripts/qa-master-route-inventory.mjs';

test('new module routes are discovered automatically without editing QA catalog',()=>{
 const dir=mkdtempSync(join(tmpdir(),'nara-qa-route-'));
 try{
  for(const path of [
   'src/app/(shell)/new-skills/page.tsx',
   'src/app/(shell)/teams/[orgId]/page.tsx',
   'src/app/api/qa-master/fixtures/route.ts',
   'src/app/@modal/private/page.tsx'
  ]){
   const full=join(dir,path),parent=full.substring(0,full.lastIndexOf('/'));
   mkdirSync(parent,{recursive:true});writeFileSync(full,'export default function Page(){}\n');
  }
  const pages=scanNextPages(join(dir,'src/app'));
  assert.deepEqual(pages.map(p=>p.path),['/new-skills','/teams/*']);
  const result=buildInventory(pages,[
   {id:'organizaciones',journeys:[{path:'/teams/{orgA}',role:'manager',expect:'allow'}]}
  ]);
  assert.equal(result.totalRoutes,2);
  assert.equal(result.mappedRoutes,1);
  assert.equal(result.unmappedRoutes,1);
  assert.deepEqual(result.routes.find(x=>x.path==='/new-skills').plannedBy,[]);
  assert.equal(result.routes.find(x=>x.path==='/new-skills').state,'UNMAPPED_QA_REVIEW');
  assert.deepEqual(result.routes.find(x=>x.path==='/teams/*').plannedBy,['organizaciones']);
  assert.equal(result.browserE2ECertified,false);
  assert.equal(result.productionAuthorized,false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('route map rejects a superficially related prefix and never marks it tested',()=>{
 const result=buildInventory([
  {path:'/pricing-plus',source:'pricing-plus/page.tsx'},
  {path:'/pricing',source:'pricing/page.tsx'}
 ],[{id:'pagos',journeys:[{path:'/pricing',role:'learner',expect:'allow'}]}]);
 assert.deepEqual(result.routes.map(x=>x.state),['UNMAPPED_QA_REVIEW','PLANNED_NOT_TESTED']);
});

test('no QA claims or provider writes occur in route inventory',()=>{
 const file=new URL('../scripts/qa-master-route-inventory.mjs',import.meta.url);
 const src=readFileSync(file,'utf8');
 assert.doesNotMatch(src,/SUPABASE_SECRET_KEY|STRIPE_SECRET_KEY|GARCILOGA_QA_FIXTURE_AGENT_KEY|fetch\(|createClient\(/);
 assert.match(src,/browserE2ECertified:false,productionAuthorized:false/);
 const r=spawnSync(process.execPath,['--check',file.pathname],{encoding:'utf8',timeout:5000});
 assert.equal(r.status,0,r.stderr);
});
