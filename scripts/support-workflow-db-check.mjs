import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite(),learner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',admin='00000000-0000-4000-8000-000000000003';let checks=0;
async function check(name,fn){await fn();checks++;console.log('PASS',name);}
async function as(role,user,fn){await db.exec(`begin;set local role ${role};set local "request.jwt.claim.sub"='${user}';`);try{const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}}
const mutate=(user,action,ticket,payload)=>as('service_role',user,()=>db.query('select public.mutate_support_ticket($1,$2,$3,$4) id',[user,action,ticket,payload]));
try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create table public.profiles(id uuid primary key,role text,status text);create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);grant usage on schema public,auth to anon,authenticated,service_role;insert into auth.users values('${learner}'),('${other}'),('${admin}');insert into profiles values('${learner}','student','active'),('${other}','student','active'),('${admin}','owner','active');`);
await db.exec(fs.readFileSync('supabase/migrations/040_add_support_system_s1.sql','utf8'));
await db.exec('grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role;');
await db.exec(fs.readFileSync('supabase/migrations/20261007213241_support_atomic_workflow.sql','utf8'));
await db.exec(fs.readFileSync('supabase/migrations/20261007225000_support_backend_only_writes.sql','utf8'));
await db.exec(fs.readFileSync('docs/operations/drafts/garciloga-support-customer-state.DRAFT.sql','utf8'));
let ticket;
await check('ticket and initial message saved together',async()=>{ticket=(await mutate(learner,'create',null,{subject:'Fictional test',description:'A fictional local support case.',category:'tecnico'})).rows[0].id;assert.equal((await db.query('select * from support_ticket_messages')).rows.length,1);});
await check('another learner sees neither ticket nor messages; cannot reply or self-promote',async()=>{assert.equal((await as('authenticated',other,()=>db.query('select * from support_tickets'))).rows.length,0);assert.equal((await as('authenticated',other,()=>db.query('select * from support_ticket_messages'))).rows.length,0);await assert.rejects(()=>mutate(other,'reply',ticket,{body:'Not my case'}));await assert.rejects(()=>mutate(learner,'update',ticket,{status:'closed',priority:'urgent'}));});
await check('clients cannot bypass backend rate limit via direct writes or privileged RPC',async()=>{await assert.rejects(()=>as('authenticated',learner,()=>db.query("insert into support_tickets(user_id,subject,description) values($1,'Bypass','Invalid bypass attempt')",[learner])));await assert.rejects(()=>as('authenticated',learner,()=>db.query("select public.mutate_support_ticket($1,'reply',$2,'{}')",[learner,ticket])));await assert.rejects(()=>as('anon',other,()=>db.query('select * from support_tickets')));});
await check('admin response, waiting status and audit saved together',async()=>{await mutate(admin,'update',ticket,{status:'waiting_user',priority:'high',body:'Please provide fictional reproduction steps.'});assert.equal((await db.query('select status from support_tickets')).rows[0].status,'waiting_user');assert.equal((await db.query('select * from admin_audit_log')).rows.length,1);});
await check('learner reply reopens waiting ticket with preserved conversation',async()=>{await mutate(learner,'reply',ticket,{body:'Here are the fictional steps.'});assert.equal((await db.query('select status from support_tickets')).rows[0].status,'open');assert.equal((await db.query('select * from support_ticket_messages')).rows.length,3);});
await check('resolve and close preserve resolution history; closed ticket rejects replies',async()=>{await mutate(admin,'update',ticket,{status:'resolved',priority:'normal',body:'Resolved in this test.'});await mutate(admin,'update',ticket,{status:'closed',priority:'normal'});const t=(await db.query('select * from support_tickets')).rows[0];assert.ok(t.resolved_at);assert.ok(t.closed_at);await assert.rejects(()=>mutate(learner,'reply',ticket,{body:'Should be denied'}));});
await check('failed message rolls back ticket state and audit; no partial success',async()=>{await db.exec("create function reject_message() returns trigger language plpgsql as $$begin if new.body='FAULT_INJECTION' then raise exception 'synthetic failure';end if;return new;end$$;create trigger reject_message before insert on support_ticket_messages for each row execute function reject_message();");const before=(await db.query('select count(*) n from admin_audit_log')).rows[0].n;await assert.rejects(()=>mutate(admin,'update',ticket,{status:'open',priority:'urgent',body:'FAULT_INJECTION'}));assert.equal((await db.query('select status from support_tickets')).rows[0].status,'closed');assert.equal((await db.query('select count(*) n from admin_audit_log')).rows[0].n,before);});
await check('failed initial message leaves no orphan ticket',async()=>{const before=(await db.query('select count(*) n from support_tickets')).rows[0].n;await assert.rejects(()=>mutate(learner,'create',null,{subject:'Failure test',description:'FAULT_INJECTION'}));assert.equal((await db.query('select count(*) n from support_tickets')).rows[0].n,before);});
await check('customer owns close and reopen, audit is idempotent',async()=>{
  const ownId=(await mutate(learner,'create',null,{subject:'Own support status',description:'Fictional local customer lifecycle trial.',category:'tecnico'})).rows[0].id;
  const action=(actor,kind)=>as('service_role',actor,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3) id',[actor,ownId,kind]));
  const count=async()=>Number((await db.query("select count(*) n from admin_audit_log where action='support_ticket_customer_state'")).rows[0].n);
  const before=await count();
  await action(learner,'close');
  let row=(await db.query('select status,closed_at,resolved_at from support_tickets where id=$1',[ownId])).rows[0];
  assert.equal(row.status,'closed');assert.ok(row.closed_at);assert.ok(row.resolved_at);
  await assert.rejects(()=>mutate(learner,'reply',ownId,{body:'Reply to closed case must fail'}));
  await action(learner,'close');
  assert.equal(await count(),before+1,'repeated close cannot duplicate audit');
  await assert.rejects(()=>action(other,'close'));
  await assert.rejects(()=>action(other,'reopen'));
  await action(learner,'reopen');
  row=(await db.query('select status,closed_at,resolved_at from support_tickets where id=$1',[ownId])).rows[0];
  assert.equal(row.status,'open');assert.equal(row.closed_at,null);assert.equal(row.resolved_at,null);
  assert.equal(await count(),before+2);
  await mutate(learner,'reply',ownId,{body:'Reopened and replied in disposable PostgreSQL.'});
  await assert.rejects(()=>action(learner,'reopen'),'open case cannot be reopened');
  await assert.rejects(()=>action(learner,'invalid'),'invalid action must be rejected');
  await assert.rejects(()=>as('authenticated',learner,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3)',[learner,ownId,'close'])));
});
await check('failed customer audit insertion rolls back ticket closure',async()=>{
  const ownId=(await mutate(learner,'create',null,{subject:'Rollback lifecycle',description:'Fictional rollback test without external services.',category:'tecnico'})).rows[0].id;
  await db.exec("create function reject_customer_audit() returns trigger language plpgsql as $$begin if new.action='support_ticket_customer_state' then raise exception 'synthetic customer audit failure';end if;return new;end$$;create trigger reject_customer_audit before insert on admin_audit_log for each row execute function reject_customer_audit();");
  const before=(await db.query('select status,closed_at,resolved_at from support_tickets where id=$1',[ownId])).rows[0];
  const auditBefore=(await db.query("select count(*) n from admin_audit_log where action='support_ticket_customer_state'")).rows[0].n;
  await assert.rejects(()=>as('service_role',learner,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3)',[learner,ownId,'close'])));
  const after=(await db.query('select status,closed_at,resolved_at from support_tickets where id=$1',[ownId])).rows[0];
  assert.deepEqual(after,before,'closure cannot commit if audit fails');
  const auditAfter=(await db.query("select count(*) n from admin_audit_log where action='support_ticket_customer_state'")).rows[0].n;
  assert.equal(auditAfter,auditBefore,'failed audit cannot leave partial side effects');
  await db.exec('drop trigger reject_customer_audit on admin_audit_log;drop function reject_customer_audit()');
});
await check('resolved case may reopen without giving another actor access',async()=>{
  const ownId=(await mutate(learner,'create',null,{subject:'Resolution check',description:'Synthetic ticket resolved by owner staff.',category:'tecnico'})).rows[0].id;
  await mutate(admin,'update',ownId,{status:'resolved',priority:'normal',body:'Resolved by fictional support administrator.'});
  const before=(await db.query('select status,resolved_at from support_tickets where id=$1',[ownId])).rows[0];
  assert.equal(before.status,'resolved');assert.ok(before.resolved_at);
  await assert.rejects(()=>as('service_role',other,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3)',[other,ownId,'reopen'])));
  await as('service_role',learner,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3)',[learner,ownId,'reopen']));
  const after=(await db.query('select status,resolved_at,closed_at from support_tickets where id=$1',[ownId])).rows[0];
  assert.equal(after.status,'open');assert.equal(after.resolved_at,null);assert.equal(after.closed_at,null);
});
await check('suspended profile cannot mutate support or customer ticket state',async()=>{await db.query("update profiles set status='suspended' where id=$1",[learner]);await assert.rejects(()=>mutate(learner,'create',null,{subject:'Suspended test',description:'This test must fail.'}));await assert.rejects(()=>as('service_role',learner,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3)',[learner,ticket,'close'])));await assert.rejects(()=>as('service_role',learner,()=>db.query('select public.set_support_ticket_customer_state($1,$2,$3)',[learner,ticket,'reopen'])));});
console.log(`${checks} support workflow checks passed with real PostgreSQL, fictional local data. No messages were sent to people.`);
}finally{await db.close();}
