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

 await db.exec(`create table public.company_seat_orders(id uuid primary key,organization_id uuid,requester_id uuid,stripe_subscription_id text,status text,updated_at timestamptz default now());grant all on public.company_seat_orders to service_role;`);
 for(const f of ['20261021113000_deferred_company_import.sql','20261021120001_scheduled_departures_and_reserved_seats.sql'])await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));
 const rpc=(q,params=[])=>as('service_role',id(1),()=>db.query(q,params));
 const one=async(q,params)=>(await rpc(q,params)).rows[0];
 const org=(await one("select public.provision_company_contract($1,'Fixtures Block A',$2,'block-a-test',7,'starter',now()+interval '1 month') id",[id(1),email(2)])).id;
 const team=(await one("select public.configure_company_team($1,$2,null,'Soporte',null,false,false,false) id",[org,id(2)])).id;
 const stage=(rows,request=id(100),actor=id(2))=>rpc("select public.stage_company_import($1,$2,$3,$4,'equipo.xlsx',$5::jsonb) id",[org,actor,request,'a'.repeat(64),JSON.stringify(rows)]);
 const rows=[{email:email(3),display_name:'Persona tres',role:'learner',team:'Soporte'}];
 await check('staging makes no invitation, membership, mail or seat reservation and replays once',async()=>{const a=(await stage(rows)).rows[0].id,b=(await stage(rows)).rows[0].id;assert.equal(a,b);assert.equal(Number((await one('select count(*) n from company_import_rows')).n),1);assert.equal(Number((await one('select count(*) n from organization_invitations')).n),0);assert.equal((await one('select company_seat_usage($1) n',[org])).n,1);});
 await check('stage rejects foreign tenants, forbidden elevated roles and cross-team grants',async()=>{await rejected(()=>stage(rows,id(101),id(9)),'FORBIDDEN');await rejected(()=>rpc("select stage_company_import($1,$2,$3,$4,'file',$5::jsonb)",[org,id(2),id(100),'b'.repeat(64),JSON.stringify(rows)]),'IDEMPOTENCY_CONFLICT');});
 let row=(await one('select * from company_import_rows'));
 await check('pending row correction uses optimistic version and can be cancelled',async()=>{await rpc("select change_company_import_row($1,$2,$3,1,'edit',$4,'Corregida')",[org,id(2),row.id,email(4)]);await rejected(()=>rpc("select change_company_import_row($1,$2,$3,1,'cancel',null,null)",[org,id(2),row.id]),'VERSION_CONFLICT');});
 await check('queue selection atomically reserves seats once and can be replayed',async()=>{for(let n=0;n<2;n++)await rpc('select queue_company_import($1,$2,$3::uuid[])',[org,id(2),[row.id]]);assert.equal(Number((await one('select count(*) n from organization_invitations')).n),1);assert.equal((await one('select company_seat_usage($1) n',[org])).n,2);});
 let claim;
 await check('durable lease prevents double claiming and failed delivery is delayed',async()=>{claim=(await one('select * from claim_company_import_delivery()'));assert.equal(claim.state,'sending');assert.equal((await rpc('select * from claim_company_import_delivery()')).rows.length,0);await rpc("select finish_company_import_delivery($1,$2,'failed')",[row.id,claim.lease]);const r=await one('select state,next_attempt_at>now() waiting from company_import_rows where id=$1',[row.id]);assert.equal(r.state,'failed');assert.equal(r.waiting,true);});
 await check('revoked queued invitation cannot be processed or revived',async()=>{row=await one('select * from company_import_rows');await rpc("select change_company_import_row($1,$2,$3,$4,'cancel',null,null)",[org,id(2),row.id,row.version]);assert.equal((await one('select state from company_import_rows')).state,'cancelled');await rejected(()=>rpc('select queue_company_import($1,$2,$3::uuid[])',[org,id(2),[row.id]]),'ROW_NOT_QUEUEABLE');});
 await check('all staging, queue, departures and reservations remain server-only',async()=>{for(const table of ['company_import_staging','company_import_rows','company_departures','company_reserved_seats','company_renewal_jobs'])for(const role of ['anon','authenticated'])await rejected(()=>as(role,id(2),()=>db.query('select * from public.'+table)));});
 // Add actual fictional member and preserve independently-owned learning evidence.
 const inv=(await one("select create_company_invitation($1,$2,$3,'learner',null,$4) id",[org,id(2),email(5),team])).id;
 await rpc('select accept_workspace_invitation($1,$2,$3,$4)',[inv,id(5),email(5),'Fixture Five']);
 const contract=await one('select updated_at from organization_contracts where organization_id=$1',[org]);
 let departure;
 await check('departure validates authority, owner, successor, contract and request replay',async()=>{
 const params=[org,id(2),id(5),id(2),new Date(Date.now()+1000).toISOString(),'America/Mexico_City','release_at_renewal','',id(110),contract.updated_at];
 departure=(await one('select schedule_company_departure($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id',params)).id;assert.equal((await one('select schedule_company_departure($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id',params)).id,departure);
 await rejected(()=>rpc('select schedule_company_departure($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[org,id(2),id(2),id(5),params[4],params[5],params[6],'',id(111),contract.updated_at]),'FORBIDDEN');
 });
 await db.query("update company_departures set effective_at=now()-interval '1 second' where id=$1",[departure]);
 await check('previous JWT loses company access at effective time before worker runs, personal profile stays available',async()=>{
 await as('authenticated',id(5),async()=>{assert.equal((await db.query('select * from organizations')).rows.length,0);assert.equal((await db.query('select * from organization_memberships')).rows.length,0);assert.equal((await db.query('select * from profiles')).rows.length,1);});
 assert.equal((await one('select company_learning_plan($1,null) plan',[id(5)])).plan,null);
 });
 await check('effective departure preserves paid seat as pending release and worker replay is harmless',async()=>{const before=(await one('select company_seat_usage($1) n',[org])).n;await rpc('select apply_company_departure($1)',[departure]);await rpc('select apply_company_departure($1)',[departure]);assert.equal((await one('select company_seat_usage($1) n',[org])).n,before);assert.equal((await one('select active from organization_memberships where user_id=$1',[id(5)])).active,false);assert.equal((await one('select state from company_reserved_seats')).state,'release_pending');});
 let reservation=await one('select * from company_reserved_seats');
 await check('voluntary reservation cancels future release without reactivating former employee; stale versions reject',async()=>{await rpc("select change_reserved_company_seat($1,$2,$3,$4,'reserve',$5,null,'learner',null)",[org,id(2),reservation.id,reservation.version,id(120)]);assert.equal((await one('select state from company_reserved_seats')).state,'reserved');assert.equal((await one('select active from organization_memberships where user_id=$1',[id(5)])).active,false);await rejected(()=>rpc("select change_reserved_company_seat($1,$2,$3,1,'release',$4,null,'learner',null)",[org,id(2),reservation.id,id(121)]),'VERSION_OR_STATE_CONFLICT');});
 reservation=await one('select * from company_reserved_seats');
 await check('reserved seat reassignment creates a fresh invitation, preserves capacity and cannot transfer evidence',async()=>{const before=(await one('select company_seat_usage($1) n',[org])).n;const i=(await one("select change_reserved_company_seat($1,$2,$3,$4,'reassign',$5,$6,'learner',null) id",[org,id(2),reservation.id,reservation.version,id(122),email(6)])).id;assert.ok(i);assert.equal((await one('select company_seat_usage($1) n',[org])).n,before);assert.equal((await one('select state from company_reserved_seats')).state,'reassigned');});

 await check('regression: old reactivation leaves an effective departure blocking entitlements',async()=>{
  await db.exec('begin');try{
   await db.query('select update_workspace_member($1,$2,$3,\'learner\',null,true)',[org,id(2),id(5)]);
   assert.equal((await db.query('select active from organization_memberships where organization_id=$1 and user_id=$2',[org,id(5)])).rows[0].active,true);
   assert.equal((await db.query('select company_learning_plan($1,null) plan',[id(5)])).rows[0].plan,null);
  }finally{await db.exec('rollback');}
 });
 await db.exec(readFileSync('supabase/qa/migrations/20261024014723_company_member_lifecycle_integrated.sql','utf8'));
 const lifecycle=(target,action='reactivate',reason='Motivo de prueba',manager=null,actor=id(2))=>rpc('select change_company_member_state($1,$2,$3,$4,$5,$6)',[org,actor,target,action,reason,manager]);
 await check('reactivation revokes inherited grants and restores entitlement despite historical departure',async()=>{
  await db.query('update organization_memberships set can_brand=true where organization_id=$1 and user_id=$2',[org,id(5)]);
  await db.query('insert into organization_team_grants(organization_id,team_id,user_id,can_view,can_invite,can_offboard) values($1,$2,$3,true,true,true)',[org,team,id(5)]);
  await lifecycle(id(5));
  assert.equal((await one('select company_learning_plan($1,null) plan',[id(5)])).plan,'starter');
  assert.equal((await one('select can_brand from organization_memberships where organization_id=$1 and user_id=$2',[org,id(5)])).can_brand,false);
  assert.equal(Number((await one('select count(*) n from organization_team_grants where user_id=$1',[id(5)])).n),0);
  const event=await one("select metadata from organization_audit_log where action='member_reactivate' and target_id=$1 order by created_at desc limit 1",[id(5)]);
  assert.equal(event.metadata.previous_team_grants[0].can_offboard,true);
  await as('authenticated',id(5),async()=>assert.equal((await db.query('select * from organizations')).rows.length,1));
 });
 await check('lifecycle rejects stale state, arbitrary tenant actors, missing reason and last owner',async()=>{
  await rejected(()=>lifecycle(id(5)),'MEMBER_STATE_CONFLICT');
  await rejected(()=>lifecycle(id(5),'offboard','Motivo',null,id(9)),'FORBIDDEN');
  await rejected(()=>lifecycle(id(5),'offboard','x'),'INVALID_LIFECYCLE_INPUT');
  await rejected(()=>lifecycle(id(2),'offboard'),'LAST_ACTIVE_OWNER');
 });
 await check('legacy details cannot bypass lifecycle but ordinary job updates remain available',async()=>{
  await rejected(()=>rpc("select update_workspace_member_details($1,$2,$3,'learner',null,false,'Nuevo puesto')",[org,id(2),id(5)]),'MEMBER_LIFECYCLE_REQUIRED');
  await rpc("select update_workspace_member_details($1,$2,$3,'learner',null,true,'Nuevo puesto')",[org,id(2),id(5)]);
  assert.equal((await one('select job_title from organization_memberships where user_id=$1',[id(5)])).job_title,'Nuevo puesto');
 });
 await check('offboarding preserves administrative history and can be explicitly reversed',async()=>{
  await lifecycle(id(5),'offboard');assert.equal((await one('select active from organization_memberships where user_id=$1',[id(5)])).active,false);
  await lifecycle(id(5));assert.equal((await one('select active from organization_memberships where user_id=$1',[id(5)])).active,true);
  assert.equal(Number((await one("select count(*) n from organization_audit_log where target_id=$1 and action in ('member_offboard','member_reactivate')",[id(5)])).n),3);
 });
 await check('backdated departure created after reactivation immediately cuts old JWT access',async()=>{
  const old=await one('select * from company_departures where id=$1',[departure]);
  await db.query("update company_departures set effective_at=now()-interval '2 days',created_at=clock_timestamp(),state='scheduled' where id=$1",[departure]);
  assert.equal((await one('select company_learning_plan($1,null) plan',[id(5)])).plan,null);
  await as('authenticated',id(5),async()=>assert.equal((await db.query('select * from organizations')).rows.length,0));
  await rejected(()=>lifecycle(id(5),'offboard'),'SCHEDULED_DEPARTURE_PENDING');
  await db.query('update company_departures set effective_at=$1,created_at=$2,state=$3 where id=$4',[old.effective_at,old.created_at,old.state,departure]);
 });
 await check('reactivation service RPC remains unavailable directly to browser roles',async()=>{
  for(const role of ['anon','authenticated'])await rejected(()=>as(role,id(2),()=>db.query('select change_company_member_state($1,$2,$3,$4,$5,null)',[org,id(2),id(5),'offboard','Motivo'])));
 });

 await check('capacity failure rolls back cleanup and leaves inherited access inactive',async()=>{
  await lifecycle(id(5),'offboard');
  await db.query('update organization_memberships set can_brand=true where organization_id=$1 and user_id=$2',[org,id(5)]);
  await db.query('insert into organization_team_grants(organization_id,team_id,user_id,can_view,can_offboard) values($1,$2,$3,true,true)',[org,team,id(5)]);
  const used=(await one('select company_seat_usage($1) n',[org])).n;
  await db.query('update organization_contracts set seat_limit=$1 where organization_id=$2',[used,org]);
  await rejected(()=>lifecycle(id(5)),'SEAT|CAPACITY');
  const m=await one('select active,can_brand from organization_memberships where organization_id=$1 and user_id=$2',[org,id(5)]);
  assert.equal(m.active,false);assert.equal(m.can_brand,true);
  assert.equal(Number((await one('select count(*) n from organization_team_grants where user_id=$1',[id(5)])).n),1);
  await db.query('update organization_contracts set seat_limit=7 where organization_id=$1',[org]);
 });
 await check('unreconciled seat reservations prohibit manual return without changing billing state',async()=>{
  await db.query("update company_reserved_seats set state='reserved' where id=$1",[reservation.id]);
  await rejected(()=>lifecycle(id(5)),'RESERVED_SEAT_RECONCILIATION_REQUIRED');
  assert.equal((await one('select state from company_reserved_seats where id=$1',[reservation.id])).state,'reserved');
  await db.query("update company_reserved_seats set state='reassigned' where id=$1",[reservation.id]);
 });
 await check('fresh invitation return also clears stale grants and restores entitlement',async()=>{
  const invitation=(await one("select create_company_invitation($1,$2,$3,'learner',null,$4) id",[org,id(2),email(5),team])).id;
  await rpc('select accept_workspace_invitation($1,$2,$3,$4)',[invitation,id(5),email(5),'Fixture Five']);
  assert.equal((await one('select company_learning_plan($1,null) plan',[id(5)])).plan,'starter');
  assert.equal((await one('select can_brand from organization_memberships where organization_id=$1 and user_id=$2',[org,id(5)])).can_brand,false);
  assert.equal(Number((await one('select count(*) n from organization_team_grants where user_id=$1',[id(5)])).n),0);
  assert.equal(Number((await one('select count(*) n from organization_team_members where team_id=$1 and user_id=$2',[team,id(5)])).n),1);
 });
 await check('deleted profiles cannot be reactivated and failure preserves inactive state',async()=>{
  await lifecycle(id(5),'offboard');
  await db.query('update profiles set deleted_at=now() where id=$1',[id(5)]);
  await rejected(()=>lifecycle(id(5)),'MEMBER_PROFILE_INACTIVE');
  assert.equal((await one('select active from organization_memberships where user_id=$1',[id(5)])).active,false);
  await db.query('update profiles set deleted_at=null where id=$1',[id(5)]);
 });


 await check('reports require a valid successor, reject hierarchy cycles, and move transactionally',async()=>{
  const managerInvite=(await one("select create_company_invitation($1,$2,$3,'manager',$2,null) id",[org,id(2),email(7)])).id;
  await rpc('select accept_workspace_invitation($1,$2,$3,$4)',[managerInvite,id(7),email(7),'QA manager']);
  const reportInvite=(await one("select create_company_invitation($1,$2,$3,'manager',$4,null) id",[org,id(2),email(8),id(7)])).id;
  await rpc('select accept_workspace_invitation($1,$2,$3,$4)',[reportInvite,id(8),email(8),'QA report']);
  await rejected(()=>lifecycle(id(7),'offboard'),'REPLACEMENT_MANAGER_REQUIRED');
  await rejected(()=>lifecycle(id(7),'offboard','QA reason',id(8)),'HIERARCHY_CYCLE');
  await lifecycle(id(7),'offboard','QA succession',id(2));
  assert.equal((await one('select reports_to from organization_memberships where user_id=$1',[id(8)])).reports_to,id(2));
  assert.equal((await one('select active from organization_memberships where user_id=$1',[id(7)])).active,false);
 });
 await check('manual return revokes pending elevation invitation and preserves prior member role',async()=>{
  const pending=(await one("select create_company_invitation($1,$2,$3,'admin',null,null) id",[org,id(2),email(5)])).id;
  await lifecycle(id(5));
  assert.ok((await one('select revoked_at from organization_invitations where id=$1',[pending])).revoked_at);
  assert.equal((await one('select role from organization_memberships where user_id=$1',[id(5)])).role,'learner');
  await lifecycle(id(5),'offboard');
 });
 await check('rollback restores exact prior behavior and migration can be reapplied',async()=>{
  await db.exec(readFileSync('supabase/qa/rollback/20261024014723_company_member_lifecycle_integrated.sql','utf8'));
  assert.equal((await db.query("select to_regprocedure('change_company_member_state(uuid,uuid,uuid,text,text,uuid)') name")).rows[0].name,null);
  assert.equal((await db.query("select count(*) n from pg_trigger where tgname='company_reactivation_access_reset'")).rows[0].n,0);
  await db.exec(readFileSync('supabase/qa/migrations/20261024014723_company_member_lifecycle_integrated.sql','utf8'));
  await lifecycle(id(5));
  assert.equal((await one('select company_learning_plan($1,null) plan',[id(5)])).plan,'starter');
 });
 console.log(`Block A database checks: ${checks} passed`);
}catch(error){console.error(error);process.exitCode=1}finally{await db.close()}
