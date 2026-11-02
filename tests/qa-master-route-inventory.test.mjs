import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {scanNextPages,buildInventory,scanNextHandlers,buildHandlerInventory} from '../scripts/qa-master-route-inventory.mjs';

test('new module routes are discovered automatically without editing QA catalog',()=>{
 const dir=mkdtempSync(join(tmpdir(),'nara-qa-route-'));
 try{
  for(const path of [
   'src/app/(shell)/new-skills/page.tsx',
   'src/app/(shell)/teams/[orgId]/page.tsx',
   'src/app/api/qa-master/fixtures/route.ts',
   'src/app/@modal/private/page.tsx'
  ]){
   const full=join(dir,path),parent=dirname(full);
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
 const r=spawnSync(process.execPath,['--check',fileURLToPath(file)],{encoding:'utf8',timeout:5000});
 assert.equal(r.status,0,r.stderr);
});

test('new routes are highlighted against a fixed previous route baseline',()=>{
 const pages=[
  {path:'/existing',source:'existing/page.tsx'},
  {path:'/new-feature',source:'new-feature/page.tsx'}
 ];
 const plans=[{id:'core',journeys:[{path:'/existing',expect:'allow'}]}];
 const report=buildInventory(pages,plans,[{source:'existing/page.tsx',path:'/existing'}]);
 assert.equal(report.newRoutes,1);
 assert.equal(report.unplannedNewRoutes,1);
 assert.deepEqual(report.newRouteSources,['new-feature/page.tsx']);
 assert.equal(report.routes.find(x=>x.path==='/existing').isNewRoute,false);
 assert.equal(report.routes.find(x=>x.path==='/new-feature').isNewRoute,true);
 assert.equal(report.browserE2ECertified,false);
});

test('baseline file preserves a known source SHA and captures existing routes',()=>{
 const baseline=JSON.parse(readFileSync(new URL('../qa/baselines/next-routes-20261101.json',import.meta.url),'utf8'));
 assert.equal(baseline.schemaVersion,1);
 assert.equal(baseline.routeCount,220);
 assert.match(baseline.sourceSha,/^[0-9a-f]{40}$/);
 assert.equal(baseline.routes.length,new Set(baseline.routes.map(x=>x.source)).size);
 assert.ok(baseline.routes.some(x=>x.path==='/'));
});

test('HTTP method inventory discovers API-only modules and does not treat handlers as certified',()=>{
 const dir=mkdtempSync(join(tmpdir(),'nara-qa-api-'));
 try{
  const app=join(dir,'app');
  const source=[
   ['app/api/billing/route.ts','export async function GET(){}\nexport const POST=async()=>{};\n'],
   ['app/api/unowned/route.js','const handler = true;\n']
  ];
  for(const [path,code] of source){
   const file=join(dir,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,code);
  }
  const handlers=scanNextHandlers(app);
  assert.deepEqual(handlers.map(h=>h.method),['GET','POST','UNKNOWN']);
  const inventory=buildHandlerInventory(handlers,[{id:'pagos'}]);
  assert.equal(inventory.httpUnits,3);
  assert.equal(inventory.unownedUnits,1);
  assert.equal(inventory.browserE2ECertified,false);
  assert.equal(inventory.productionAuthorized,false);
  assert.deepEqual(inventory.handlers.filter(h=>h.path==='/api/billing').map(h=>h.moduleOwners),[['pagos'],['pagos']]);
  assert.ok(inventory.handlers.every(h=>h.status==='NOT_COVERED'));
  assert.equal(inventory.handlers.find(h=>h.path==='/api/unowned').reason,'NO_MODULE_OWNS_HANDLER');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
