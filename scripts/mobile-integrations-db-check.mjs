// PGlite check for PR #220 server integrations (push, widget, mobile evidence, offline sync).
// Runs the real migration over a minimal stub of the tables it depends on.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [ANA,LUIS,MGR,OUT,ORG,SUB,SUB2]=[1,2,3,4,10,20,21].map(id);
let checks=0;const check=async(name,fn)=>{await fn();checks++;console.log('PASS',name);};
async function as(role,user,fn){await db.exec(`begin; set local role ${role}; set local "request.jwt.claim.sub"='${user}';`);try{const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}}
const svc=(sql,params)=>as('service_role',ANA,()=>db.query(sql,params));
async function rejected(fn,code){let m='';try{await fn();}catch(e){m=String(e.message);}assert.ok(m,'expected rejection');if(code)assert.match(m,new RegExp(code));}
const TOKEN='f'.repeat(64),HASH='a'.repeat(64);
try{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema codezero_private; create schema storage;
 grant usage on schema auth,codezero_private,public,storage to authenticated,service_role;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table public.profiles(id uuid primary key references auth.users,status text not null default 'active',deleted_at timestamptz);
 create table public.organizations(id uuid primary key);
 create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean not null default true,primary key(organization_id,user_id));
 create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean);
 create table public.user_inbox_notifications(id uuid primary key default gen_random_uuid(),user_id uuid,dedupe_key text,category text,title text,href text,created_at timestamptz default now());
 create table public.notice_read_states(user_id uuid,event_key text);
 create table public.learning_assignments(organization_id uuid,user_id uuid,activity_key text,due_at timestamptz);
 create table public.learning_evidence(organization_id uuid,user_id uuid,activity_key text,completed boolean);
 create table public.learning_practice_submissions(id uuid primary key,user_id uuid,organization_id uuid,unique(id,user_id));
 create table public.learning_evidence_history(id uuid primary key default gen_random_uuid(),submission_id uuid,review_source text);
 create table public.ops_schedules(kind text primary key,every_minutes integer,offset_minutes integer,priority integer);
 grant select on all tables in schema public,codezero_private to service_role;
 grant insert,update,delete on all tables in schema public to service_role;
 grant select on public.organization_memberships to authenticated;`);
 await db.exec(fs.readFileSync('supabase/migrations/20261025150000_mobile_server_integrations.sql','utf8'));
 await db.exec(`insert into auth.users values('${ANA}'),('${LUIS}'),('${MGR}'),('${OUT}');
  insert into public.profiles(id) values('${ANA}'),('${LUIS}'),('${MGR}'),('${OUT}');
  insert into public.organizations values('${ORG}');
  insert into public.organization_memberships values('${ORG}','${ANA}',true),('${ORG}','${MGR}',true),('${ORG}','${LUIS}',true);
  insert into codezero_private.organization_access values('${ORG}','${MGR}','${ANA}',true),('${ORG}','${LUIS}','${ANA}',false);
  insert into public.learning_practice_submissions values('${SUB}','${ANA}','${ORG}'),('${SUB2}','${LUIS}',null);
  insert into public.learning_assignments values('${ORG}','${ANA}','route_unit:1',now()+interval '2 days'),('${ORG}','${ANA}','route_unit:2',now()+interval '20 days'),('${ORG}','${ANA}','route_unit:3',now()+interval '1 day');
  insert into public.learning_evidence values('${ORG}','${ANA}','route_unit:3',true);`);

 await check('push: consent required, token moves between accounts, clients never read tokens',async()=>{
  await rejected(()=>svc(`select public.mobile_register_push('${ANA}','android','install-ana-000001','${TOKEN}',array[]::text[])`),'CONSENT_REQUIRED');
  await rejected(()=>svc(`select public.mobile_register_push('${ANA}','android','install-ana-000001','${TOKEN}',array['secret'])`));
  await svc(`select public.mobile_register_push('${ANA}','android','install-ana-000001','${TOKEN}',array['assignment','review'])`);
  await svc(`select public.mobile_register_push('${LUIS}','android','install-luis-00001','${TOKEN}',array['assignment'])`);
  const rows=(await db.query(`select user_id,push_token from public.mobile_devices order by user_id`)).rows;
  assert.equal(rows.find(r=>r.user_id===ANA).push_token,null,'previous account loses the reassigned token');
  assert.equal(rows.find(r=>r.user_id===LUIS).push_token,TOKEN);
  await rejected(()=>as('authenticated',LUIS,()=>db.query(`select push_token from public.mobile_devices`)));
  assert.equal((await as('authenticated',LUIS,()=>db.query(`select id from public.mobile_devices`))).rows.length,1);
  assert.equal((await as('authenticated',OUT,()=>db.query(`select id from public.mobile_devices`))).rows.length,0);
  await svc(`select public.mobile_register_push('${ANA}','ios','install-ana-000001','${'e'.repeat(64)}',array['assignment'])`);
 });
 await check('push queue: only consented categories, generic routing, invalid tokens retired, idempotent claim',async()=>{
  await db.exec(`insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href) values('${ANA}','a1','assignment','Asignación privada','/role-training'),('${ANA}','n1','news','Noticia','/news')`);
  const claimed=(await svc(`select * from public.mobile_push_claim(10)`)).rows;
  assert.equal(claimed.length,1);assert.equal(claimed[0].category,'assignment');assert.equal(claimed[0].platform,'ios');
  assert.equal((await svc(`select * from public.mobile_push_claim(10)`)).rows.length,0,'leased rows are not claimed twice');
  assert.equal((await svc(`select public.mobile_push_finish('${claimed[0].id}','${claimed[0].lease}',false,null,'APNS_410',false,true) s`)).rows[0].s,'dead');
  assert.equal((await db.query(`select push_token from public.mobile_devices where user_id='${ANA}'`)).rows[0].push_token,null);
  await rejected(()=>as('authenticated',ANA,()=>db.query(`select * from public.mobile_push_claim(10)`)));
 });
 await check('widget: hashed token, counts only, expiry and revocation',async()=>{
  await rejected(()=>svc(`select public.mobile_issue_widget_token('${ANA}','android','install-ana-000001','${HASH}',90)`),'INVALID_EXPIRY');
  await svc(`select public.mobile_issue_widget_token('${ANA}','android','install-ana-000001','${HASH}',30)`);
  const s=(await svc(`select * from public.mobile_widget_summary('${HASH}')`)).rows[0];
  assert.equal(s.pending_assignments,2);assert.equal(s.due_soon,1);assert.equal(s.unread_notices,2);
  assert.deepEqual(Object.keys(s).sort(),['due_soon','next_due_at','pending_assignments','unread_notices']);
  await rejected(()=>svc(`select * from public.mobile_widget_summary('${'b'.repeat(64)}')`),'INVALID_TOKEN');
  await svc(`select public.mobile_revoke('${ANA}','install-ana-000001','widget')`);
  await rejected(()=>svc(`select * from public.mobile_widget_summary('${HASH}')`),'INVALID_TOKEN');
 });
 await check('evidence: own unreviewed submission only, five max, reviewer scope, withdrawal',async()=>{
  const attach=(user,sub,n)=>svc(`select public.attach_mobile_evidence('${user}','${sub}','photo','image/webp',1000,'${'c'.repeat(64)}','${user}/${id(900+n)}.webp',null,365) id`);
  await rejected(()=>attach(ANA,SUB2,0),'SUBMISSION_NOT_FOUND');
  const ev=(await attach(ANA,SUB,1)).rows[0].id;
  for(const n of [2,3,4,5])await attach(ANA,SUB,n);
  await rejected(()=>attach(ANA,SUB,6),'EVIDENCE_LIMIT');
  assert.equal((await svc(`select public.can_view_mobile_evidence('${MGR}','${ev}') ok`)).rows[0].ok,true);
  assert.equal((await svc(`select public.can_view_mobile_evidence('${LUIS}','${ev}') ok`)).rows[0].ok,false,'view-only access is not enough');
  assert.equal((await svc(`select public.can_view_mobile_evidence('${OUT}','${ev}') ok`)).rows[0].ok,false);
  assert.equal((await as('authenticated',LUIS,()=>db.query(`select id from public.learning_mobile_evidence`))).rows.length,0);
  assert.match((await svc(`select public.withdraw_mobile_evidence('${ANA}','${ev}') p`)).rows[0].p,/\.webp$/);
  assert.equal((await svc(`select public.can_view_mobile_evidence('${ANA}','${ev}') ok`)).rows[0].ok,false);
  await db.exec(`insert into public.learning_evidence_history(submission_id,review_source) values('${SUB}','manager')`);
  await rejected(()=>attach(ANA,SUB,7),'ALREADY_REVIEWED');
 });
 await check('offline sync ledger: one row per mutation, server-only',async()=>{
  await svc(`insert into public.mobile_sync_mutations(user_id,mutation_id,kind,status) values('${ANA}','mutation-000000001','practice_progress','pending')`);
  await rejected(()=>svc(`insert into public.mobile_sync_mutations(user_id,mutation_id,kind,status) values('${ANA}','mutation-000000001','practice_progress','pending')`),'duplicate');
  await rejected(()=>as('authenticated',ANA,()=>db.query(`select * from public.mobile_sync_mutations`)));
 });
 console.log(`mobile integrations DB check: ${checks} checks passed`);
}finally{await db.close();}
