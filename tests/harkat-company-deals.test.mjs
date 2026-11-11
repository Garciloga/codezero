import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
import {createFixture,id,legacyRows,legacySql} from './helpers/harkat-overview-fixture.mjs';
const migration=readFileSync('supabase/migrations/20261111101252_harkat_company_deals.sql','utf8');
const load=async(db,ids)=>(await db.query('select crm_company_deals($1::uuid[]) as data',[ids])).rows[0].data;
test('server loader rejects malformed or unrelated rows, deduplicates requests and retains no response cache',async()=>{
 const result=await build({entryPoints:['lib/crm-company-deals.ts'],bundle:true,write:false,platform:'node',format:'cjs',external:['server-only']});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>({}),module,module.exports);
 const {loadCrmCompanyDeals}=module.exports;
 let calls=0;const valid={id:id(7),name:'Vínculo archivado',organization_id:id(900)};
 let response={data:[valid],error:null};
 const admin={async rpc(name,args){calls++;assert.equal(name,'crm_company_deals');assert.deepEqual(args.p_organization_ids,[id(900)]);return response;}};
 assert.equal((await loadCrmCompanyDeals(admin,[])).size,0);assert.equal(calls,0);
 assert.deepEqual((await loadCrmCompanyDeals(admin,[id(900),id(900)])).get(id(900)),valid);
 for(const data of [null,{},[null],[{...valid,name:null}],[{...valid,organization_id:id(901)}],[valid,valid]]){
  response={data,error:null};await assert.rejects(loadCrmCompanyDeals(admin,[id(900)]),/CRM_COMPANY_DEALS_UNAVAILABLE/);
 }
 response={data:[],error:{code:'missing'}};await assert.rejects(loadCrmCompanyDeals(admin,[id(900)]),/CRM_COMPANY_DEALS_UNAVAILABLE/);
 response={data:[],error:null};assert.equal((await loadCrmCompanyDeals(admin,[id(900)])).size,0);
});
test('company projection matches the legacy first match, including archived, closed and tied deals without a portfolio cap',async()=>{
 const db=await createFixture(2362);
 try{
  await db.exec(migration);
  const ids=Array.from({length:100},(_,i)=>id(90000+i));
  await db.query('update crm_accounts set organization_id=($1::uuid[])[1+(right(id::text,4)::int%100)]',[ids]);
  await db.query('update crm_accounts set organization_id=null where id=$1',[id(1)]);
  await db.exec('set role service_role');
  const previous=await legacyRows(db);
  const expected=ids.flatMap(org=>{const a=previous.find(a=>a.organization_id===org);return a?[{id:a.id,name:a.name,organization_id:a.organization_id}]:[];}).sort((a,b)=>a.organization_id.localeCompare(b.organization_id));
  assert.deepEqual(await load(db,ids),expected);
  assert.deepEqual(await load(db,[...ids,ids[0],null,id(99999)]),expected);
  assert.deepEqual(await load(db,[]),[]);assert.deepEqual(await load(db,null),[]);
  assert.ok(expected.some(a=>a.id.endsWith('7')||a.id.endsWith('0')),'archives remain eligible');
  const result=await load(db,[ids[2]]);assert.deepEqual(result,expected.filter(a=>a.organization_id===ids[2]));
  for(const role of ['anon','authenticated']){await db.exec(`reset role;set role ${role}`);await assert.rejects(load(db,ids),/permission denied/);}
  await db.exec('reset role');
  await db.exec(`insert into crm_accounts(id,name,stage,source,updated_at) select gen_random_uuid(),'Sin vínculo '||n,'lead','web',now()+interval '1 day' from generate_series(1,20001)n`);
  assert.deepEqual(await load(db,ids),expected,'unrelated accounts beyond 20k never hide linked records');
  const fn=(await db.query("select prosecdef,provolatile,proconfig from pg_proc where oid='crm_company_deals(uuid[])'::regprocedure")).rows[0];
  assert.equal(fn.prosecdef,false);assert.equal(fn.provolatile,'s');
 }finally{await db.close();}
});
test('record synthetic company-link transfer and query plan',{skip:!process.env.HARKAT_COMPANY_METRICS_OUT},async()=>{
 const db=await createFixture(2362);
 try{
  await db.exec(migration);
  const ids=Array.from({length:100},(_,i)=>id(90000+i));
  await db.query('update crm_accounts set organization_id=($1::uuid[])[1+(right(id::text,4)::int%100)]',[ids]);
  await db.exec('analyze crm_accounts');
  const before=[],after=[];let rows,archives,deals;
  for(let sample=0;sample<6;sample++){
   let start=performance.now();rows=[];archives=[];
   for(let offset=0;;offset+=250){const batch=(await db.query(legacySql+' limit 250 offset $1',[offset])).rows.map(r=>r.row);rows.push(...batch);if(batch.length<250)break;}
   for(let offset=0;;offset+=250){const batch=(await db.query('select account_id,archived_at from crm_outbound_account_archives order by account_id limit 250 offset $1',[offset])).rows;archives.push(...batch);if(batch.length<250)break;}
   ids.map(org=>rows.find(a=>a.organization_id===org));if(sample)before.push(performance.now()-start);
   start=performance.now();deals=await load(db,ids);if(sample)after.push(performance.now()-start);
  }
  const median=a=>a.sort((a,b)=>a-b)[2];
  const plan=(await db.query('explain(analyze,buffers,format json) select id,name,organization_id from crm_accounts where organization_id=$1 order by updated_at desc,id desc limit 1',[ids[0]])).rows;
  const metrics={environment:'PGlite local; 2362 synthetic accounts, 100 linked companies, no contacts; fixed data, 1 warmup + 5 samples; no network/CPU throttle; shared executor load must be recorded for each run',baseline:{portfolioRequests:Math.floor(rows.length/250)+1+Math.floor(archives.length/250)+1,jsonBytes:Buffer.byteLength(JSON.stringify({rows,archives})),medianMs:median(before)},projection:{portfolioRequests:1,rows:deals.length,jsonBytes:Buffer.byteLength(JSON.stringify(deals)),medianMs:median(after)},representativeSingleCompanyPlan:plan};
  writeFileSync(process.env.HARKAT_COMPANY_METRICS_OUT,JSON.stringify(metrics,null,2)+'\n');console.log('COMPANY_METRICS',JSON.stringify({...metrics,representativeSingleCompanyPlan:undefined}));
 }finally{await db.close();}
});
