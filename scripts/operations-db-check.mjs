// Disposable PostgreSQL check for CRM-01, ENT-IMPORT-01, seats/offboarding, retention and closed beta.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const email = n => `persona${n}@codezero.example.test`;
let checks=0;
const check = (name,fn) => fn().then(()=>{checks++; console.log('PASS',name);});
async function as(role,user,fn){
 await db.exec(`begin; set local role ${role}; set local "request.jwt.claim.sub"='${user}';`);
 try {const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}
}
async function rejected(fn,code){let caught=null;try{await fn();}catch(e){caught=e;}assert.ok(caught,'expected rejection'+(code?' '+code:''));if(code)assert.match(String(caught.message),new RegExp(code));}
const USERS=14;
try {
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; grant usage on schema auth to authenticated,service_role;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key references auth.users,role text,status text,full_name text,email text,plan_name text not null default 'free',created_at timestamptz not null default now()-interval '60 days',deleted_at timestamptz);
 alter table public.profiles enable row level security;
 grant select on public.profiles to authenticated;
 create policy profiles_own on public.profiles for select to authenticated using(id=auth.uid());
 create table public.levels(id bigint primary key,level_number integer unique,title text,status text);
 create table public.lessons(id bigint primary key,level_id bigint,status text,title text);
 create table public.level_exams(id bigint primary key,level_id bigint,status text,title text);
 create table public.level_projects(id bigint primary key,level_id bigint,status text,title text);
 create table public.lesson_progress(user_id uuid,lesson_id bigint,status text);
 create table public.exam_attempts(id bigint generated always as identity,user_id uuid,exam_id bigint,passed boolean,score integer default 80,created_at timestamptz default now());
 create table public.project_submissions(id bigint generated always as identity,user_id uuid,project_id bigint,status text,score integer default 80,updated_at timestamptz default now());
 create table public.platform_usage_daily(user_id uuid,day date,section text,clicks integer,visits integer,last_seen timestamptz,primary key(user_id,day,section));
 grant usage on schema public to anon,authenticated,service_role;
 grant select on all tables in schema public to service_role;
 insert into auth.users(id,email,email_confirmed_at) values ${Array.from({length:USERS},(_,i)=>`('${id(i+1)}','${email(i+1)}',now())`).join(',')};
 insert into public.profiles(id,role,status,full_name,email) values ${Array.from({length:USERS},(_,i)=>`('${id(i+1)}','${i===0?'owner':'user'}','active','Persona ${i+1}','${email(i+1)}')`).join(',')};`);
 const sandbox=readdirSync('supabase/sandbox/migrations').find(f=>f.endsWith('_enterprise_workspace_sandbox.sql'));
 await db.exec(readFileSync('supabase/sandbox/migrations/'+sandbox,'utf8'));
 await db.exec(`create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated,service_role;grant select on storage.objects to authenticated;grant all on all tables in schema storage to service_role;`);
 for(const f of ['20261007222517_vivo_enterprise_workspace.sql','20261008062034_company_teams_entitlements.sql','20261008071824_company_contract_indexes.sql','20261008073155_company_active_scope_guards.sql','20261008130141_company_invitation_retry_controls.sql'])
  await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
 await db.exec(readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8'));
 const rpc=(q,params=[])=>as('service_role',id(1),()=>db.query(q,params));
 const one=async(q,params)=>(await rpc(q,params)).rows[0];
 const org=(await one("select public.provision_company_contract($1,'Compañía Import',$2,'contract-import',6,'enterprise',now()+interval '1 year') id",[id(1),email(2)])).id;
 const team=(await one("select public.configure_company_team($1,$2,null,'Soporte',null,false,false,false) id",[org,id(2)])).id;
 const accept=(n,inv)=>rpc('select public.accept_workspace_invitation($1,$2,$3,$4)',[inv,id(n),email(n),`Persona ${n}`]);
 const usage=async()=>Number((await one('select public.company_seat_usage($1) n',[org])).n);
 const importRows=(rows,actor=2)=>rpc("select * from public.import_company_invitations($1,$2,'equipo.xlsx',$3::jsonb)",[org,id(actor),JSON.stringify(rows)]);

 await check('bulk import is all-or-nothing: one unknown team rolls back every invitation',async()=>{
  await rejected(()=>importRows([{email:email(3),role:'supervisor',team:'Soporte'},{email:email(4),role:'learner',team:'No existe'}]),'UNKNOWN_TEAM');
  assert.equal(await usage(),1);
  assert.equal(Number((await one('select count(*) n from public.company_import_batches')).n),0);
 });
 await check('bulk import cannot exceed contracted seats',async()=>{
  await rejected(()=>importRows([3,4,5,6,7,8].map(n=>({email:email(n),role:'learner'}))),'SEAT_LIMIT');
  assert.equal(await usage(),1);
 });
 await check('people outside the company cannot import',async()=>{
  await rejected(()=>importRows([{email:email(3),role:'learner'}],9),'FORBIDDEN');
 });
 await check('valid import creates invitations with team and job title; title lands on acceptance',async()=>{
  const r=(await importRows([{email:email(3),role:'supervisor',team:'Soporte',job_title:'Supervisora',display_name:'Laura'},{email:email(4),role:'learner',job_title:'Analista'}])).rows;
  assert.equal(r.length,2);assert.equal(await usage(),3);
  const inv=await one('select team_id,job_title,invited_name,import_batch_id from public.organization_invitations where id=$1',[r[0].invitation]);
  assert.equal(inv.team_id,team);assert.equal(inv.job_title,'Supervisora');assert.equal(inv.invited_name,'Laura');assert.ok(inv.import_batch_id);
  await accept(3,r[0].invitation);await accept(4,r[1].invitation);
  assert.equal((await one('select job_title from public.organization_memberships where organization_id=$1 and user_id=$2',[org,id(3)])).job_title,'Supervisora');
  assert.equal(await usage(),3);
 });
 await check('import resolves the direct manager by verified email of an active non-learner',async()=>{
  const r=(await importRows([{email:email(5),role:'learner',reports_to_email:email(3)}])).rows;await accept(5,r[0].invitation);
  assert.equal((await one('select reports_to from public.organization_memberships where organization_id=$1 and user_id=$2',[org,id(5)])).reports_to,id(3));
  await rejected(()=>importRows([{email:email(6),role:'learner',reports_to_email:email(4)}]),'INVALID_MANAGER');
 });
 await check('offboarding frees the seat, moves reports to the successor and removes team access',async()=>{
  await rpc('select public.configure_company_team($1,$2,$3,$4,$5,true,true,true)',[org,id(2),team,'Soporte',id(3)]);
  await rejected(()=>rpc("select public.offboard_company_member($1,$2,$3,null,'left_company')",[org,id(3),id(4)]),'FORBIDDEN');
  await rejected(()=>rpc("select public.offboard_company_member($1,$2,$2,null,'left_company')",[org,id(2)]),'SELF');
  await rejected(()=>rpc("select public.offboard_company_member($1,$2,$3,$4,'left_company')",[org,id(2),id(3),id(5)]),'SUCCESSOR_INVALID');
  const before=await usage();
  await rpc("select public.offboard_company_member($1,$2,$3,$4,'left_company')",[org,id(2),id(3),id(2)]);
  assert.equal(await usage(),before-1);
  assert.equal((await one('select reports_to from public.organization_memberships where organization_id=$1 and user_id=$2',[org,id(5)])).reports_to,id(2));
  assert.equal(Number((await one('select count(*) n from public.organization_team_grants where organization_id=$1 and user_id=$2',[org,id(3)])).n),0);
  assert.equal(Number((await one('select count(*) n from public.organization_team_members where organization_id=$1 and user_id=$2',[org,id(3)])).n),0);
  assert.equal((await one("select count(*) n from public.organization_audit_log where action='member_offboarded'")).n>0,true);
  await rejected(()=>rpc("select public.offboard_company_member($1,$2,$3,null,'left_company')",[org,id(2),id(3)]),'INACTIVE');
  await rejected(()=>rpc("select public.offboard_company_member($1,$2,$2,null,'left_company')",[org,id(4)]),'FORBIDDEN');
 });
 await check('the company owner cannot be offboarded',async()=>{
  await rpc("select public.update_workspace_member_details($1,$2,$3,'admin',null,true,'')",[org,id(2),id(4)]);
  await rejected(()=>rpc("select public.offboard_company_member($1,$2,$3,null,'other')",[org,id(4),id(2)]),'OWNER');
 });
 await check('reassignment hands the seat to a new invitation atomically',async()=>{
  const before=await usage();
  const inv=(await one("select public.reassign_company_seat($1,$2,$3,$4,'learner',null) id",[org,id(2),id(5),email(7)])).id;
  assert.ok(inv);assert.equal(await usage(),before);
  assert.equal((await one("select count(*) n from public.company_seat_events where action='reassigned' and invitation_id=$1",[inv])).n>0,true);
  // Failure in the invitation step keeps the original member active.
  await rejected(()=>rpc("select public.reassign_company_seat($1,$2,$3,$4,'learner',null)",[org,id(2),id(4),email(2)]),'ALREADY_MEMBER');
  assert.equal((await one('select active from public.organization_memberships where organization_id=$1 and user_id=$2',[org,id(4)])).active,true);
 });
 await check('CRM: only platform staff mutate; transitions follow the pipeline; closed deals stay closed',async()=>{
  await rejected(()=>rpc("select public.crm_create_account($1,'ACME','web',null,null,null,null,null,null,null)",[id(2)]),'FORBIDDEN');
  const acc=(await one("select public.crm_create_account($1,'ACME SA','referral','Ana','ana@acme.example','+5215555555555',20,498000,'Llamar',now()+interval '2 days') id",[id(1)])).id;
  await rejected(()=>rpc("select public.crm_move_stage($1,$2,'won',null,null,null)",[id(1),acc]),'INVALID_TRANSITION');
  for(const s of ['contacted','demo','proposal'])await rpc('select public.crm_move_stage($1,$2,$3,null,null,null)',[id(1),acc,s]);
  await rejected(()=>rpc("select public.crm_move_stage($1,$2,'lost',null,null,null)",[id(1),acc]));
  await rpc("select public.crm_move_stage($1,$2,'won',null,$3,'Firmó')",[id(1),acc,org]);
  const row=await one('select stage,closed_at,organization_id from public.crm_accounts where id=$1',[acc]);
  assert.equal(row.stage,'won');assert.ok(row.closed_at);assert.equal(row.organization_id,org);
  await rejected(()=>rpc("select public.crm_move_stage($1,$2,'lead',null,null,null)",[id(1),acc]),'INVALID_TRANSITION');
  await rejected(()=>rpc("select public.crm_add_note($1,$2,'nota',null,null)",[id(1),acc]),'ACCOUNT_CLOSED');
  assert.equal(Number((await one('select count(*) n from public.crm_activities where account_id=$1',[acc])).n),5);
 });
 await check('server-only tables are invisible to signed-in users and anonymous clients',async()=>{
  for(const table of ['crm_accounts','crm_contacts','retention_alerts','beta_participants','company_seat_events','company_import_batches']){
   await rejected(()=>as('authenticated',id(2),()=>db.query(`select * from public.${table}`)));
   await rejected(()=>as('anon',id(2),()=>db.query(`select * from public.${table}`)));
  }
  await rejected(()=>as('authenticated',id(1),()=>db.query("select public.crm_create_account($1,'X','web',null,null,null,null,null,null,null)",[id(1)])));
 });
 await check('retention alerts are deduplicated and resolved only by staff; signals aggregate seat usage',async()=>{
  const signals=(await rpc('select * from public.retention_org_signals()')).rows;
  assert.equal(signals.length,1);assert.equal(signals[0].used,await usage());
  const alert={kind:'low_seat_usage',severity:'warning',organization_id:org,dedupe_key:'low_seat_usage:'+org+':2026-10',detail:{used:2}};
  assert.equal((await one('select public.record_retention_alerts($1::jsonb) n',[JSON.stringify([alert,alert])])).n,1);
  assert.equal((await one('select public.record_retention_alerts($1::jsonb) n',[JSON.stringify([alert])])).n,0);
  const a=(await one('select id from public.retention_alerts')).id;
  await rejected(()=>rpc('select public.resolve_retention_alert($1,$2)',[id(2),a]),'FORBIDDEN');
  await rpc('select public.resolve_retention_alert($1,$2)',[id(1),a]);
  await rejected(()=>rpc('select public.record_retention_alerts($1::jsonb)',[JSON.stringify([{...alert,dedupe_key:'x',organization_id:null}])]));
 });
 await check('closed beta caps at 20, requires consent to be active and limits feedback',async()=>{
  for(let n=2;n<=USERS;n++)await rpc('select public.beta_invite($1,$2)',[id(1),email(n)]);
  await rejected(()=>rpc('select public.beta_invite($1,$2)',[id(2),email(3)]),'FORBIDDEN');
  await rejected(()=>rpc('select public.beta_submit_feedback($1,$2,5,$3)',[id(3),'learning','Muy útil']),'FORBIDDEN');
  await rpc("select public.beta_set_status($1,$1,'active')",[id(3)]);
  assert.ok((await one('select consent_at from public.beta_participants where user_id=$1',[id(3)])).consent_at);
  await rejected(()=>rpc("select public.beta_set_status($1,$2,'active')",[id(1),id(4)]),'FORBIDDEN');
  for(let i=0;i<10;i++)await rpc('select public.beta_submit_feedback($1,$2,4,$3)',[id(3),'practice','Comentario '+i]);
  await rejected(()=>rpc('select public.beta_submit_feedback($1,$2,4,$3)',[id(3),'practice','Uno más']),'RATE_LIMITED');
  // Fill to the cap with extra learner accounts.
  for(let n=USERS+1;n<=USERS+8;n++){await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id(n),email(n)]);await db.query("insert into public.profiles(id,role,status,full_name,email) values($1,'user','active','P',$2)",[id(n),email(n)]);}
  for(let n=USERS+1;n<=USERS+7;n++)await rpc('select public.beta_invite($1,$2)',[id(1),email(n)]);
  assert.equal(Number((await one("select count(*) n from public.beta_participants where status in ('invited','active','completed')")).n),20);
  await rejected(()=>rpc('select public.beta_invite($1,$2)',[id(1),email(USERS+8)]),'BETA_FULL');
  await rpc("select public.beta_set_status($1,$1,'withdrawn')",[id(4)]);
  await rpc('select public.beta_invite($1,$2)',[id(1),email(USERS+8)]);
 });
 await check('lifecycle purge removes only expired operational records',async()=>{
  await db.query("update public.retention_alerts set resolved_at=now()-interval '181 days'");
  const purged=(await one('select public.purge_operational_data() r')).r;
  assert.equal(purged.retention_alerts,1);assert.equal(purged.beta_feedback,0);
  assert.equal(Number((await one('select count(*) n from public.beta_feedback')).n),10);
 });
 console.log(`Operations database checks: ${checks} passed`);
} catch(error){console.error(error);process.exitCode=1;}
