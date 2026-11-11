import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {filterCrmRows} from '../lib/crm-workspace.ts';
const migration=readFileSync(new URL('../supabase/migrations/20261111101237_harkat_account_page.sql',import.meta.url),'utf8');
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const stages=['lead','contacting','contacted','qualified','demo','proposal','negotiation','nurture','on_hold','won','lost'];
const rows=Array.from({length:2362},(_,i)=>({id:uuid(i+1),name:`Empresa ${i+1}`,stage:stages[i%11],source:i%2?'web':'outbound',organization_id:null,expected_seats:5,expected_mxn_cents:10000,next_step:null,next_step_at:null,lost_reason:null,updated_at:'2026-11-10T00:00:00+00:00',closed_at:null,crm_contacts:[{full_name:i===2100?'Ángela Muñoz':'Persona',email:`p${i}@example.test`,phone:i===2101?'%_\\12345678':null}]})).reverse();
const archived=new Set(rows.filter((_,i)=>i%7===0).map(r=>r.id));
test('SQL list matches existing filters, complete counts, page clamps and selected details; tenant roles denied',async t=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create table crm_accounts(id uuid primary key,name text,stage text,source text,organization_id uuid,expected_seats integer,expected_mxn_cents bigint,next_step text,next_step_at timestamptz,lost_reason text,updated_at timestamptz,closed_at timestamptz);
   create table crm_contacts(id uuid default gen_random_uuid(),account_id uuid,full_name text,email text,phone text);
   create index crm_contacts_account_idx on crm_contacts(account_id);
   create table crm_outbound_account_archives(account_id uuid primary key,archived_at timestamptz default now());
   alter table crm_accounts enable row level security;alter table crm_contacts enable row level security;alter table crm_outbound_account_archives enable row level security;
   grant select on all tables in schema public to service_role;`);
  await db.exec(migration);
  await db.query(`insert into crm_accounts select x.id,x.name,x.stage,x.source,null,5,10000,null,null,null,x.updated_at,null from jsonb_to_recordset($1) as x(id uuid,name text,stage text,source text,updated_at timestamptz)`,[JSON.stringify(rows)]);
  await db.query(`insert into crm_contacts(account_id,full_name,email,phone) select x.id,c.full_name,c.email,c.phone from jsonb_to_recordset($1) as x(id uuid,crm_contacts jsonb) cross join lateral jsonb_to_recordset(x.crm_contacts) c(full_name text,email text,phone text)`,[JSON.stringify(rows)]);
  await db.query(`insert into crm_outbound_account_archives(account_id) select value::uuid from jsonb_array_elements_text($1)`,[JSON.stringify([...archived])]);
  const call=async(f={},page=1,isArchived=false,selected=null)=>(await db.query('select crm_account_page($1,$2,$3,$4,$5,$6,$7) as data',[f.q??'',f.stage??'',f.source??'',f.segment??'',isArchived,page,selected])).rows[0].data;
  await db.exec('set role service_role');
  for(const f of [{},{q:'angela munoz'},{q:'p2100@'},{q:'%_\\'},{q:'does not exist'},{source:'unknown'},{stage:'invalid',segment:'invalid'},{stage:'qualified'},{segment:'oportunidades',source:'outbound'},{q:'Empresa 2',segment:'prospectos'}]){
   for(const a of [false,true])for(const p of [1,2,999999999999]){
    const expected=filterCrmRows(rows.filter(r=>archived.has(r.id)===a),f);
    const got=await call(f,p,a,uuid(1));
    const page=Math.min(p,Math.max(1,Math.ceil(expected.length/50)));
    assert.equal(got.total,expected.length,JSON.stringify(f));assert.equal(got.page,page);
    assert.deepEqual(got.rows.map(r=>r.id),expected.slice((page-1)*50,page*50).map(r=>r.id));
    assert.equal(got.active_count,rows.length-archived.size);assert.equal(got.archived_count,archived.size);
    assert.equal(got.selected.id,uuid(1));assert.equal(got.selected.crm_contacts[0].email,'p0@example.test');
   }
  }
  await t.test('authenticated and anonymous DB roles cannot invoke the platform RPC',async()=>{
   await db.exec('reset role;set role authenticated');await assert.rejects(call(),/permission denied/);
   await db.exec('reset role;set role anon');await assert.rejects(call(),/permission denied/);
  });
  await db.exec('reset role');
  const oldSql=`select a.*,coalesce((select jsonb_agg(jsonb_build_object('full_name',c.full_name,'email',c.email,'phone',c.phone)) from crm_contacts c where c.account_id=a.id),'[]') as crm_contacts from crm_accounts a order by updated_at desc,id desc limit 250 offset $1`;
  const before=[],after=[];let oldRows,newPage;
  for(let sample=0;sample<6;sample++){
   let start=performance.now();oldRows=[];
   for(let offset=0;offset<rows.length;offset+=250)oldRows.push(...(await db.query(oldSql,[offset])).rows);
   if(sample)before.push(performance.now()-start);
   start=performance.now();newPage=await call();if(sample)after.push(performance.now()-start);
  }
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  const metrics={environment:'PGlite local; synthetic 2362 accounts, 1 contact each; 1 warmup + 5 samples; no network throttling',baseline:{accountRequests:10,rows:oldRows.length,jsonBytes:Buffer.byteLength(JSON.stringify(oldRows)),medianQueryMs:median(before)},final:{accountRequests:1,rows:newPage.rows.length,jsonBytes:Buffer.byteLength(JSON.stringify(newPage)),medianQueryMs:median(after)}};
  if(process.env.P0_METRICS_OUT)writeFileSync(process.env.P0_METRICS_OUT,JSON.stringify(metrics,null,2)+'\n');
  console.log('SYNTHETIC_METRICS',JSON.stringify(metrics));
  await db.exec(`insert into crm_accounts(id,name,stage,source,updated_at) select gen_random_uuid(),'Extra '||i,'lead','web',now() from generate_series(1,20001) i`);
  const beyond=await call();assert.equal(beyond.active_count,rows.length-archived.size+20001);assert.equal(beyond.rows.length,50);
 }finally{await db.close();}
});
