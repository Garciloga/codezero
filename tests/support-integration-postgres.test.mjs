import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const a='00000000-0000-4000-8000-000000000001';
const b='00000000-0000-4000-8000-000000000002';
const owner='00000000-0000-4000-8000-000000000003';
const evidence='supabase/migrations/20261015120000_support_ticket_module_evidence.sql';
const lifecycle='docs/operations/drafts/garciloga-support-operator-lifecycle.DRAFT.sql';
const customer='docs/operations/drafts/garciloga-support-customer-state.DRAFT.sql';
for (const order of [[evidence,customer,lifecycle],[customer,lifecycle,evidence]]) {
 test('support integrated PostgreSQL order '+order.map(p=>p===evidence?'91':p===lifecycle?'75':'67').join(' → '), async t=>{
 const db=new PGlite();
 const q=(s,p)=>db.query(s,p);
 async function as(role,actor,task){
  await db.exec(`begin; set local role ${role};`);
  await q("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);
  try {const r=await task();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}
 }
 const mutate=(actor,action,id,payload={})=>as('service_role',actor,async()=>
  (await q('select mutate_support_ticket($1,$2,$3,$4) id',[actor,action,id,payload])).rows[0].id);
 const op=(actor,id,action,payload={})=>as('service_role',actor,()=>q('select support_operator_action($1,$2,$3,$4)',[actor,id,action,payload]));
 const own=(actor,id,action)=>as('service_role',actor,()=>q('select set_support_ticket_customer_state($1,$2,$3)',[actor,id,action]));
 const create=(actor=a,extra={})=>mutate(actor,'create',null,{subject:'Synthetic integrated issue',description:'Fictional reproduction details.',affected_module:'android',...extra});
 const row=async id=>(await q('select * from support_tickets where id=$1',[id])).rows[0];
 try {
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create schema storage;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table profiles(id uuid primary key,role text,status text);
 create table admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 grant usage on schema public,auth,storage to anon,authenticated,service_role;
 insert into auth.users values('${a}'),('${b}'),('${owner}');
 insert into profiles values('${a}','student','active'),('${b}','student','active'),('${owner}','owner','active');`);
 for(const p of ['supabase/migrations/040_add_support_system_s1.sql','supabase/migrations/20261007213241_support_atomic_workflow.sql','supabase/migrations/20261007225000_support_backend_only_writes.sql',...order]){
 if(p.includes('support_atomic'))await db.exec('grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role');
 await db.exec(read(p));
 }
 await t.test('module, image, SLA and private notes coexist',async()=>{
 const id=await create(a,{evidence_id:'00000000-0000-4000-8000-000000000055'});
 assert.equal((await row(id)).evidence_path,a+'/00000000-0000-4000-8000-000000000055.webp');
 assert.ok((await row(id)).first_response_due_at);
 await op(owner,id,'note',{body:'Private fictional operator note'});
 await assert.rejects(()=>as('authenticated',a,()=>q('select * from support_ticket_internal_notes')));
 await assert.rejects(()=>as('authenticated',a,()=>q('select actor_user_id from support_ticket_events')));
 });
 await t.test('legacy update cannot bypass mandatory operator resolution',async()=>{
 const id=await create();
 await assert.rejects(()=>mutate(owner,'update',id,{status:'closed',priority:'urgent'}),/SUPPORT_OPERATOR_REQUIRED/);
 assert.equal((await row(id)).status,'open');
 });
 await t.test('customer reply reopens resolution without stale summary and records actor',async()=>{
 const id=await create();await op(owner,id,'resolve',{body:'Synthetic issue resolved with evidence.'});
 await mutate(a,'reply',id,{body:'Still reproducible in this fixture.'});
 const r=await row(id);assert.equal(r.status,'open');assert.equal(r.resolution_summary,null);assert.equal(r.reopened_count,1);
 const e=(await q("select actor_user_id from support_ticket_events where ticket_id=$1 and event_type='status_changed' order by id desc limit 1",[id])).rows[0];
 assert.equal(e.actor_user_id,a);
 });
 await t.test('customer explicit reopen clears summary and attributes its event',async()=>{
 const id=await create();await op(owner,id,'resolve',{body:'Synthetic resolution for customer reopen.'});
 await own(a,id,'reopen');assert.equal((await row(id)).resolution_summary,null);
 assert.equal((await q("select actor_user_id from support_ticket_events where ticket_id=$1 and event_type='status_changed' order by id desc limit 1",[id])).rows[0].actor_user_id,a);
 });
 await t.test('outsider cannot manipulate IDs, messages, history or privileged RPC',async()=>{
 const id=await create();
 assert.equal((await as('authenticated',b,()=>q('select id from support_tickets where id=$1',[id]))).rows.length,0);
 assert.equal((await as('authenticated',b,()=>q('select id from support_ticket_messages where ticket_id=$1',[id]))).rows.length,0);
 assert.equal((await as('authenticated',b,()=>q('select id from support_ticket_events where ticket_id=$1',[id]))).rows.length,0);
 await assert.rejects(()=>mutate(b,'reply',id,{body:'Outsider forged ticket ID'}),/TICKET_NOT_FOUND/);
 await assert.rejects(()=>own(b,id,'close'),/TICKET_NOT_FOUND/);
 for(const role of ['anon','authenticated'])await assert.rejects(()=>as(role,a,()=>q("select support_operator_action($1,$2,'note',$3)",[owner,id,{body:'Forged actor'}])));
 });
 await t.test('revoked profile and missing identity cannot operate',async()=>{
 const id=await create();await q("update profiles set status='suspended' where id=$1",[owner]);
 await assert.rejects(()=>op(owner,id,'priority',{priority:'urgent'}),/FORBIDDEN/);
 await q("update profiles set status='active' where id=$1",[owner]);
 await assert.rejects(()=>mutate(null,'create',null,{subject:'Invalid session',description:'No verified identity exists.'}),/FORBIDDEN/);
 assert.equal((await as('authenticated',null,()=>q('select id from support_tickets'))).rows.length,0);
 });
 await t.test('creation retry returns same ticket and rejects changed payload for that key',async()=>{
 const key='00000000-0000-4000-8000-000000000099';
 const payload={request_id:key,request_fingerprint:'a'.repeat(64)};
 const id=await create(a,payload);
 const before=(await q('select count(*) n from support_ticket_messages')).rows[0].n;
 const replay=await create(a,payload);assert.equal(replay,id);
 assert.equal((await q('select count(*) n from support_ticket_messages')).rows[0].n,before);
 await assert.rejects(()=>create(a,{...payload,request_fingerprint:'b'.repeat(64)}),/REQUEST_CONFLICT/);
 assert.notEqual(await create(b,payload),id,'Request keys must be scoped to the owner');
 for(const bad of [{request_id:'../bad',request_fingerprint:'a'.repeat(64)},{request_id:key,request_fingerprint:null},{request_id:key,request_fingerprint:12}])
  await assert.rejects(()=>create(a,bad),/INVALID_REQUEST_ID/);
 });
 await t.test('repeated close is idempotent without duplicated audit or history',async()=>{
 const id=await create();await op(owner,id,'resolve',{body:'Synthetic resolution for idempotent close.'});await op(owner,id,'close');
 const counts=async()=>[(await q('select count(*) n from admin_audit_log')).rows[0].n,(await q('select count(*) n from support_ticket_events')).rows[0].n];
 const before=await counts();await op(owner,id,'close');assert.deepEqual(await counts(),before);
 });
 await t.test('audit failure rolls back message, state and history atomically',async()=>{
 const id=await create();
 await db.exec(`create function fail_w5_audit() returns trigger language plpgsql as $$begin raise exception 'W5_FAIL_AUDIT';end$$;create trigger fail_w5_audit before insert on admin_audit_log for each row execute function fail_w5_audit();`);
 const snapshot=async()=>({ticket:await row(id),messages:(await q('select * from support_ticket_messages where ticket_id=$1 order by id',[id])).rows,events:(await q('select * from support_ticket_events where ticket_id=$1 order by id',[id])).rows});
 const before=await snapshot();await assert.rejects(()=>op(owner,id,'reply',{body:'Must fully rollback.'}),/W5_FAIL_AUDIT/);assert.deepEqual(await snapshot(),before);
 await db.exec('drop trigger fail_w5_audit on admin_audit_log');
 });
 } finally {await db.close();}
 });
}
