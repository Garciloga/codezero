import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {build} from 'esbuild';
const migration=readFileSync('supabase/migrations/20261111034928_harkat_company_page.sql','utf8');
const page=async(db,n)=>(await db.query('select crm_company_page($1) as data',[n])).rows[0].data;
async function fixture(size=1203){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create table organizations(id uuid primary key,name text not null,active boolean not null,created_at timestamptz not null);
 alter table organizations enable row level security;grant select on organizations to service_role;
 insert into organizations select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
  case when i%4=0 then 'Águila' when i%4=1 then 'Cliente' when i%4=2 then 'Société' else 'Empresa' end,
  i%3<>0,'2026-11-11T00:00:00Z' from generate_series(1,${size}) i;`);
 await db.exec(migration);return db;
}
test('SQL company pages expose every organization beyond the Data API ceiling with stable duplicate-name ordering and service-only execution',async()=>{
 const db=await fixture();
 try{
  await db.exec('set role service_role');
  const expected=(await db.query('select id from organizations order by name,id')).rows.map(r=>r.id),seen=[];
  for(let n=1;n<=25;n++){const r=await page(db,n);assert.equal(r.total,1203);assert.equal(r.page,n);assert.ok(r.rows.length<=50);seen.push(...r.rows.map(r=>r.id));}
  assert.deepEqual(seen,expected);assert.equal(new Set(seen).size,1203);
  assert.equal((await page(db,'9223372036854775807')).page,25);
  for(const n of [null,0,-1])assert.equal((await page(db,n)).page,1);
  for(const role of ['anon','authenticated']){await db.exec(`reset role;set role ${role}`);await assert.rejects(page(db,1),/permission denied/);}
  await db.exec('reset role;delete from organizations');
  assert.deepEqual(await page(db,999),{rows:[],page:1,total:0});
  const fn=(await db.query("select prosecdef,provolatile from pg_proc where oid='crm_company_page(bigint)'::regprocedure")).rows[0];assert.equal(fn.prosecdef,false);assert.equal(fn.provolatile,'s');
 }finally{await db.close();}
});
test('server page and service loaders reject incomplete metadata or unavailable scoped services and never cache across calls',async()=>{
 const result=await build({entryPoints:['lib/crm-company-page.ts'],bundle:true,write:false,platform:'node',format:'cjs',external:['server-only']});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>({}),module,module.exports);
 const {loadCrmCompanyPage,loadCrmCompanyServices}=module.exports;
 let calls=0,response={data:{rows:[],page:1,total:0},error:null};
 const admin={async rpc(_name,args){calls++;assert.equal(args.p_page,1);return response;},from(){throw Error('unexpected query');}};
 for(const n of [undefined,'bad','-2','999999999999999999999'])assert.equal((await loadCrmCompanyPage(admin,n)).total,0);
 assert.equal(calls,4);
 for(const data of [{rows:[],page:0,total:0},{rows:[],page:1,total:1},{rows:[],page:2,total:0},null]){response={data,error:null};await assert.rejects(loadCrmCompanyPage(admin),/CRM_COMPANIES_UNAVAILABLE/);}
 assert.deepEqual(await loadCrmCompanyServices(admin,[],false),{contracts:[],subs:null});
 assert.deepEqual(await loadCrmCompanyServices(admin,[],true),{contracts:[],subs:[]});
 const reads=[];let error=null,foreign=false;
 const scoped={from(table){return {select(){return this;},in(column,ids){reads.push({table,column,ids});return Promise.resolve({error,data:foreign?[{organization_id:'other'}]:[]});}};}};
 await loadCrmCompanyServices(scoped,['one','one'],false);assert.deepEqual(reads.map(r=>r.table),['organization_contracts']);
 reads.length=0;await loadCrmCompanyServices(scoped,['one'],true);assert.deepEqual(reads.map(r=>r.table),['organization_contracts','talent_subscriptions']);assert.ok(reads.every(r=>r.ids.length===1));
 error={code:'unavailable'};await assert.rejects(loadCrmCompanyServices(scoped,['one'],true),/CRM_COMPANY_SERVICES_UNAVAILABLE/);
 error=null;foreign=true;await assert.rejects(loadCrmCompanyServices(scoped,['one'],true),/CRM_COMPANY_SERVICES_UNAVAILABLE/);
});
test('record synthetic company page transfer with a simulated 1000-row Data API limit',{skip:!process.env.HARKAT_COMPANY_PAGE_METRICS_OUT},async()=>{
 const db=await fixture();
 try{
  const before=[],after=[];let old,next;
  for(let i=0;i<6;i++){
   let start=performance.now();old=(await db.query('select * from organizations order by name limit 1000')).rows;if(i)before.push(performance.now()-start);
   start=performance.now();next=await page(db,1);if(i)after.push(performance.now()-start);
  }
  await db.exec('analyze organizations');
  const plan=(await db.query('explain(analyze,buffers,format json) select id,name,active,created_at from organizations order by name,id limit 50')).rows;
  const median=a=>a.sort((a,b)=>a-b)[2];
  const metrics={environment:'PGlite; 1203 synthetic companies; 1 warmup + 5 samples; simulated Data API maximum=1000; no network/CPU throttling; shared executor, timings not isolated',before:{rows:old.length,hiddenCompanies:203,jsonBytes:Buffer.byteLength(JSON.stringify(old)),medianMs:median(before)},after:{rows:next.rows.length,total:next.total,pages:25,jsonBytes:Buffer.byteLength(JSON.stringify(next)),medianMs:median(after)},scopedServiceMaximumRowsPerTable:50,representativeFirstPagePlan:plan};
  writeFileSync(process.env.HARKAT_COMPANY_PAGE_METRICS_OUT,JSON.stringify(metrics,null,2)+'\n');console.log('COMPANY_PAGE_METRICS',JSON.stringify({...metrics,representativeFirstPagePlan:undefined}));
 }finally{await db.close();}
});
