import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const customer='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const agent='00000000-0000-4000-8000-000000000003';
const k='00000000-0000-4000-8000-000000000090';

test('support action replay: real isolated PostgreSQL semantics (draft only)',{timeout:90000},async t=>{
 const db=new PGlite();
 const q=(sql,args)=>db.query(sql,args);
 async function as(role,actor,fn){
  await db.exec('begin;set local role '+role+';');
  await q("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);
  try{const result=await fn();await db.exec('commit');return result;}
  catch(error){await db.exec('rollback');throw error;}
 }
 const create=(actor=customer)=>as('service_role',actor,async()=>
  (await q('select public.mutate_support_ticket($1,$2,$3,$4) id',
   [actor,'create',null,{subject:'Synthetic issue',description:'Reproducible fictional issue.'}])).rows[0].id);
 const replay=(actor,id,action,key,payload)=>as('service_role',actor,async()=>
  (await q('select public.submit_support_action_once($1,$2,$3,$4,$5) id',
   [actor,id,action,key,payload])).rows[0].id);
 const scalar=(sql,args)=>q(sql,args).then(x=>Number(Object.values(x.rows[0])[0]));
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create table public.profiles(id uuid primary key,role text,status text);
  create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  grant usage on schema public,auth,storage to anon,authenticated,service_role;
  insert into auth.users values('${customer}'),('${other}'),('${agent}');
  insert into profiles values('${customer}','student','active'),
     ('${other}','student','active'),('${agent}','owner','active');`);
  for(const path of [
   'supabase/migrations/040_add_support_system_s1.sql',
   'supabase/migrations/20261007213241_support_atomic_workflow.sql',
   'supabase/migrations/20261007225000_support_backend_only_writes.sql',
   'supabase/migrations/20261015120000_support_ticket_module_evidence.sql',
   'docs/operations/drafts/garciloga-support-customer-state.DRAFT.sql',
   'docs/operations/drafts/garciloga-support-operator-lifecycle.DRAFT.sql',
   'docs/operations/drafts/garciloga-support-action-idempotency.DRAFT.sql'
  ]) {
   if(path.includes('support_atomic_workflow')){
    await db.exec('grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role;');
   }
   await db.exec(read(path));
  }
  const id=await create();
  const otherId=await create(other);
  await t.test('customer replay returns same ticket and one message',async()=>{
   const body={body:'Customer follow-up with fictional details.'};
   await replay(customer,id,'customer_reply',k,body);
   await replay(customer,id,'customer_reply',k,body);
   assert.equal(await scalar('select count(*) from support_ticket_messages where ticket_id=$1',[id]),2);
   assert.equal(await scalar('select count(*) from support_action_receipts where actor_id=$1',[customer]),1);
  });
  await t.test('changed body, ticket or action with same key is rejected',async()=>{
   await assert.rejects(()=>replay(customer,id,'customer_reply',k,{body:'Different body'}),/REQUEST_CONFLICT/);
   await assert.rejects(()=>replay(customer,otherId,'customer_reply',k,{body:'Customer follow-up with fictional details.'}),/TICKET_NOT_FOUND/);
   await assert.rejects(()=>replay(customer,id,'operator_note',k,{body:'Customer follow-up with fictional details.'}),/FORBIDDEN/);
  });
  await t.test('same key across different customers has isolated scope',async()=>{
   await replay(other,otherId,'customer_reply',k,{body:'Synthetic other customer response.'});
   assert.equal(await scalar('select count(*) from support_action_receipts where request_id=$1',[k]),2);
   await assert.rejects(()=>replay(other,id,'customer_reply','00000000-0000-4000-8000-000000000091',{body:'Forgery'}),/TICKET_NOT_FOUND/);
  });
  await t.test('SQL rejects omitted status, null fields and unapproved payload keys',async()=>{
   await assert.rejects(()=>replay(agent,id,'operator_reply','00000000-0000-4000-8000-000000000095',{body:'Missing state'}),/INVALID_STATUS/);
   await assert.rejects(()=>replay(agent,id,'operator_reply','00000000-0000-4000-8000-000000000096',{body:'Null state',status:null}),/INVALID_STATUS/);
   await assert.rejects(()=>replay(customer,id,'customer_reply','00000000-0000-4000-8000-000000000097',{body:'Bad extra property',status:'waiting_user'}),/INVALID_ACTION_REQUEST/);
   await assert.rejects(()=>replay(customer,id,'customer_reply','00000000-0000-4000-8000-000000000098',{body:null}),/INVALID_BODY/);
   assert.equal(await scalar("select count(*) from support_action_receipts where request_id in ('00000000-0000-4000-8000-000000000095','00000000-0000-4000-8000-000000000096','00000000-0000-4000-8000-000000000097','00000000-0000-4000-8000-000000000098')"),0);
  });
  await t.test('operator note replay preserves private note and single audit',async()=>{
   const key='00000000-0000-4000-8000-000000000092';
   const payload={body:'Synthetic note visible to platform staff only.'};
   await replay(agent,id,'operator_note',key,payload);
   await replay(agent,id,'operator_note',key,payload);
   assert.equal(await scalar('select count(*) from support_ticket_internal_notes where ticket_id=$1',[id]),1);
   assert.equal(await scalar("select count(*) from admin_audit_log where action='support_operator_note'"),1);
   await assert.rejects(()=>as('authenticated',customer,()=>q('select * from support_action_receipts')));
  });
  await t.test('operator reply replay never doubles public messages or audit',async()=>{
   const key='00000000-0000-4000-8000-000000000093';
   const payload={body:'Please retry your fictional workflow.',status:'waiting_user'};
   await replay(agent,id,'operator_reply',key,payload);
   await replay(agent,id,'operator_reply',key,payload);
   assert.equal(await scalar("select count(*) from support_ticket_messages where ticket_id=$1 and sender_role='admin'",[id]),1);
   assert.equal(await scalar("select count(*) from admin_audit_log where action='support_operator_reply'"),1);
   assert.equal((await q('select status from support_tickets where id=$1',[id])).rows[0].status,'waiting_user');
  });
  await t.test('failed mutation rolls back receipt with its message',async()=>{
   const key='00000000-0000-4000-8000-000000000094';
   await db.exec(`create function reject_replay_message() returns trigger language plpgsql as $$
     begin if new.body='FAULT_INJECTION' then raise exception 'SYNTHETIC_FAIL';end if;return new;end$$;
     create trigger reject_replay_message before insert on support_ticket_messages
     for each row execute function reject_replay_message();`);
   await assert.rejects(()=>replay(customer,id,'customer_reply',key,{body:'FAULT_INJECTION'}),/SYNTHETIC_FAIL/);
   assert.equal(await scalar('select count(*) from support_action_receipts where request_id=$1',[key]),0);
   await db.exec('drop trigger reject_replay_message on support_ticket_messages');
   await replay(customer,id,'customer_reply',key,{body:'FAULT_INJECTION'});
   assert.equal(await scalar('select count(*) from support_action_receipts where request_id=$1',[key]),1);
  });
  await t.test('suspended actor cannot replay even a previously accepted key',async()=>{
   await q("update profiles set status='suspended' where id=$1",[customer]);
   await assert.rejects(()=>replay(customer,id,'customer_reply',k,{body:'Customer follow-up with fictional details.'}),/FORBIDDEN/);
   await q("update profiles set status='active' where id=$1",[customer]);
  });
  await t.test('authenticated role cannot call backend-only mutation directly',async()=>{
   await assert.rejects(()=>as('authenticated',customer,()=>q('select public.submit_support_action_once($1,$2,$3,$4,$5)',
      [customer,id,'customer_reply',k,{body:'Forged'}])));
  });
 }finally{await db.close();}
});
