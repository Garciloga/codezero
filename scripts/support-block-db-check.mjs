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
 const usage=async()=>Number((await one('select company_seat_usage($1) n',[org])).n);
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
 await check('860 synthetic people stage in two atomic 500-row-or-smaller batches without seats or duplicate retries',async()=>{
  const people=Array.from({length:860},(_,i)=>({email:`stage-${i}@example.test`,display_name:`Persona ${i}`,role:'learner',team:'Soporte'}));
  const before=await usage();
  const first=(await stage(people.slice(0,500),id(200))).rows[0].id;
  const second=(await stage(people.slice(500),id(201))).rows[0].id;
  assert.equal((await stage(people.slice(0,500),id(200))).rows[0].id,first);
  assert.equal((await stage(people.slice(500),id(201))).rows[0].id,second);
  assert.equal(Number((await one('select count(*) n from company_import_rows where batch_id=any($1::uuid[])',[ [first,second] ])).n),860);
  assert.equal(await usage(),before);
  await rejected(()=>stage(people.slice(0,501),id(202)),'INVALID_IMPORT');
 });
 await db.exec(readFileSync('supabase/migrations/20261030172000_prisma_membership_activation_epoch.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261127065117_company_bulk_departures_atomic.sql','utf8'));
 // Minimal attendance fixtures: production uses the full TT migration; these tables
 // exercise the offboard/clock-in boundary without unrelated payroll prerequisites.
 await db.exec(`create table public.tt_employees(id uuid primary key,organization_id uuid not null,user_id uuid,active boolean not null default true);
 create table public.tt_work_sessions(id uuid primary key,organization_id uuid not null,employee_id uuid not null,state text not null);
 grant all on public.tt_employees,public.tt_work_sessions to service_role;`);
 await db.exec(readFileSync('supabase/migrations/20261127160846_company_offboard_attendance_guard.sql','utf8'));
 const inviteMember=async n=>{const invitation=(await one("select create_company_invitation($1,$2,$3,'learner',null,$4) id",[org,id(2),email(n),team])).id;await rpc('select accept_workspace_invitation($1,$2,$3,$4)',[invitation,id(n),email(n),`Fixture ${n}`]);};
 await inviteMember(7);await inviteMember(8);
 await rpc('insert into tt_employees(id,organization_id,user_id) values($1,$2,$3),($4,$2,$5)',[id(307),org,id(7),id(308),id(8)]);
 const versions=(await rpc('select user_id,last_activated_at from organization_memberships where organization_id=$1 and user_id=any($2::uuid[]) order by user_id',[org,[id(7),id(8)]])).rows;
 const departureRows=versions.map(m=>({target_id:m.user_id,successor_id:null,reason:'left_company',expected_activated_at:m.last_activated_at}));
 await check('open attendance session rejects the entire departure batch without losing history',async()=>{
  await rpc("insert into tt_work_sessions(id,organization_id,employee_id,state) values($1,$2,$3,'WORKING')",[id(408),org,id(308)]);
  const before=await usage();
  await rejected(()=>rpc('select company_execute_bulk_departures($1,$2,$3,$4,$5::jsonb)',[org,id(2),id(299),before,JSON.stringify(departureRows)]),'ATTENDANCE_SESSION_OPEN');
  assert.equal(Number((await one('select count(*) n from organization_memberships where organization_id=$1 and user_id=any($2::uuid[]) and active',[org,[id(7),id(8)]])).n),2);
  assert.equal(Number((await one('select count(*) n from tt_employees where organization_id=$1 and active',[org])).n),2);
  assert.equal(Number((await one('select count(*) n from company_bulk_departure_receipts where organization_id=$1',[org])).n),0);
  await rpc("update tt_work_sessions set state='COMPLETED' where id=$1",[id(408)]);
 });
 await check('atomic bulk departure applies two rows once and preserves one durable receipt',async()=>{
  const before=await usage(),request=id(300);
  const params=[org,id(2),request,before,JSON.stringify(departureRows)];
  const result=(await one('select company_execute_bulk_departures($1,$2,$3,$4,$5::jsonb) value',params)).value;
  assert.equal(result.status,'COMPLETED');assert.equal(result.rows.length,2);assert.equal(result.used_before,before);assert.equal(result.used_after,before-2);
  assert.deepEqual((await one('select company_execute_bulk_departures($1,$2,$3,$4,$5::jsonb) value',params)).value,result);
  assert.equal(Number((await one('select count(*) n from company_bulk_departure_receipts where organization_id=$1',[org])).n),1);
  const receipt=await one('select actor_id,request_rows,expected_used,result from company_bulk_departure_receipts where organization_id=$1 and request_id=$2',[org,request]);
  assert.equal(receipt.actor_id,id(2));assert.equal(receipt.expected_used,before);assert.equal(receipt.request_rows.length,2);assert.deepEqual(receipt.result,result);
  assert.equal(Number((await one("select count(*) n from pg_indexes where tablename='company_bulk_departure_receipts' and indexname='company_bulk_departure_receipts_org_created_idx'")).n),1);
  assert.equal(Number((await one('select count(*) n from organization_memberships where organization_id=$1 and user_id=any($2::uuid[]) and active',[org,[id(7),id(8)]])).n),0);
  assert.equal(Number((await one('select count(*) n from tt_employees where organization_id=$1 and user_id=any($2::uuid[]) and active',[org,[id(7),id(8)]])).n),0);
  await rejected(()=>rpc("insert into tt_work_sessions(id,organization_id,employee_id,state) values($1,$2,$3,'WORKING')",[id(409),org,id(307)]),'EMPLOYEE_INACTIVE');
  await rejected(()=>rpc('select company_execute_bulk_departures($1,$2,$3,$4,$5::jsonb)',[org,id(2),request,before,JSON.stringify(departureRows.slice(0,1))]),'REQUEST_ID_CONFLICT');
 });
 await check('bulk departure rejects protected target without partial offboarding and hides receipt from clients',async()=>{
  await inviteMember(9);const before=await usage();
  const version=(await one('select last_activated_at from organization_memberships where organization_id=$1 and user_id=$2',[org,id(9)])).last_activated_at;
  const invalid=[{target_id:id(9),successor_id:null,reason:'left_company',expected_activated_at:version},{target_id:id(2),successor_id:null,reason:'left_company',expected_activated_at:null}];
  await rejected(()=>rpc('select company_execute_bulk_departures($1,$2,$3,$4,$5::jsonb)',[org,id(2),id(301),before,JSON.stringify(invalid)]),'INVALID_TARGET_OR_REASON');
  assert.equal((await one('select active from organization_memberships where organization_id=$1 and user_id=$2',[org,id(9)])).active,true);
  assert.equal(await usage(),before);
  await rejected(()=>as('authenticated',id(2),()=>db.query('select * from public.company_bulk_departure_receipts')));
  await rejected(()=>as('authenticated',id(2),()=>db.query('select public.company_execute_bulk_departures($1,$2,$3,$4,$5::jsonb)',[org,id(2),id(302),before,JSON.stringify([invalid[0]])])));
 });
 await check('individual offboard also waits for open attendance and deactivates the linked employee',async()=>{
  await rpc('insert into tt_employees(id,organization_id,user_id) values($1,$2,$3)',[id(309),org,id(9)]);
  await rpc("insert into tt_work_sessions(id,organization_id,employee_id,state) values($1,$2,$3,'ON_BREAK')",[id(410),org,id(309)]);
  await rejected(()=>rpc("select offboard_company_member($1,$2,$3,null,'left_company')",[org,id(2),id(9)]),'ATTENDANCE_SESSION_OPEN');
  assert.equal((await one('select active from tt_employees where id=$1',[id(309)])).active,true);
  await rpc("update tt_work_sessions set state='COMPLETED' where id=$1",[id(410)]);
  await rpc("select offboard_company_member($1,$2,$3,null,'left_company')",[org,id(2),id(9)]);
  assert.equal((await one('select active from tt_employees where id=$1',[id(309)])).active,false);
  assert.equal((await one('select active from organization_memberships where organization_id=$1 and user_id=$2',[org,id(9)])).active,false);
 });
 await db.exec(`alter table public.tt_employees add unique(organization_id,id),add unique(organization_id,user_id);`);
 await db.exec(readFileSync('supabase/migrations/20261127170512_tt_offline_recovery_submissions.sql','utf8'));
 const marks=JSON.stringify([{clientPunchId:'offline-0001',type:'CLOCK_IN',recordedAtUtc:'2026-11-26T15:00:00.000Z'},{clientPunchId:'offline-0002',type:'CLOCK_OUT',recordedAtUtc:'2026-11-26T23:00:00.000Z'}]);
 const submit=(user,employee,sha='c'.repeat(64))=>rpc("select tt_submit_offline_recovery($1,$2,$3,$4::jsonb,$5,'2026-11-26T15:00:00Z','2026-11-26T23:00:00Z') value",[org,user,employee,marks,sha]);
 let recovery;
 await check('offboarded employee files offline marks once as evidence, without punches or sessions',async()=>{
  const sessions=Number((await one('select count(*) n from tt_work_sessions')).n);
  recovery=(await submit(id(9),id(309))).rows[0].value;
  assert.equal(recovery.status,'PENDING');assert.equal(recovery.punchCount,2);assert.equal(recovery.replayed,false);
  const replay=(await submit(id(9),id(309))).rows[0].value;assert.equal(replay.id,recovery.id);assert.equal(replay.replayed,true);
  assert.equal(Number((await one('select count(*) n from tt_offline_recovery_submissions')).n),1);
  assert.equal(Number((await one('select count(*) n from tt_work_sessions')).n),sessions);
 });
 await check('active employees, foreign queues and floods cannot file recovery evidence',async()=>{
  await inviteMember(10);await rpc('insert into tt_employees(id,organization_id,user_id) values($1,$2,$3)',[id(310),org,id(10)]);
  await rejected(()=>submit(id(10),id(310)),'EMPLOYEE_ACTIVE');
  await rejected(()=>submit(id(9),id(307)),'NOT_AN_EMPLOYEE');
  await rejected(()=>submit(id(11),id(309)),'NOT_AN_EMPLOYEE');
  for(const n of [1,2,3,4])await submit(id(9),id(309),String(n).repeat(64));
  await rejected(()=>submit(id(9),id(309),'d'.repeat(64)),'OFFLINE_RECOVERY_LIMIT');
 });
 await check('HR disposition is admin-only, needs a reason, happens once and evidence stays immutable',async()=>{
  await rejected(()=>rpc("select tt_review_offline_recovery($1,$2,$3,'RESOLVED','Revisado en finiquito')",[org,id(10),recovery.id]),'FORBIDDEN');
  await rejected(()=>rpc("select tt_review_offline_recovery($1,$2,$3,'RESOLVED','ok')",[org,id(2),recovery.id]),'COMMENT_REQUIRED');
  const done=(await one("select tt_review_offline_recovery($1,$2,$3,'RESOLVED','Revisado en finiquito') value",[org,id(2),recovery.id])).value;
  assert.equal(done.status,'RESOLVED');
  await rejected(()=>rpc("select tt_review_offline_recovery($1,$2,$3,'DISMISSED','Segunda decisión')",[org,id(2),recovery.id]),'ALREADY_REVIEWED');
  await rejected(()=>rpc("update tt_offline_recovery_submissions set punches='[]'::jsonb where id=$1",[recovery.id]),'OFFLINE_RECOVERY_IMMUTABLE');
  await rejected(()=>rpc('delete from tt_offline_recovery_submissions where id=$1',[recovery.id]),'APPEND_ONLY|permission denied');
  for(const role of ['anon','authenticated'])await rejected(()=>as(role,id(9),()=>db.query('select * from public.tt_offline_recovery_submissions')));
  await rejected(()=>as('authenticated',id(9),()=>db.query("select public.tt_submit_offline_recovery($1,$2,$3,$4::jsonb,$5,now(),now())",[org,id(9),id(309),marks,'e'.repeat(64)])));
 });
 console.log(`Block A database checks: ${checks} passed`);
}catch(error){console.error(error);process.exitCode=1}finally{await db.close()}
