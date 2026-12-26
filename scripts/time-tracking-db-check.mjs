// Time Tracking: la migración aplica sobre la base comercial, el acceso depende del derecho `time_tracking`,
// RLS aísla empresas y empleados, las marcas crudas y la bitácora son append-only, y un periodo cerrado
// congela tarjetas y cubetas.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const db=new PGlite();const U=()=>randomUUID();
const adminA=U(),supA=U(),empA=U(),empA2=U(),adminB=U(),noModule=U();
const orgA=U(),orgB=U(),orgC=U();
await db.exec(`create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create schema codezero_private;
create table auth.users(id uuid primary key);
create table public.profiles(id uuid primary key,role text,status text);
create table public.organizations(id uuid primary key,name text,active boolean not null default true);
create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid,role text,active boolean not null default true,primary key(organization_id,user_id));
create table public.organization_contracts(organization_id uuid primary key references public.organizations(id),reference text,seat_limit int,plan_name text,valid_until timestamptz,active boolean,recorded_by uuid,updated_at timestamptz default now());
create table public.crm_accounts(id uuid primary key default gen_random_uuid(),organization_id uuid,stage text,closed_at timestamptz,lost_reason text,updated_at timestamptz default now());`);
for(const id of [adminA,supA,empA,empA2,adminB,noModule]){await db.query(`insert into auth.users values($1)`,[id]);await db.query(`insert into profiles values($1,'learner','active')`,[id]);}
await db.query(`insert into organizations(id,name) values($1,'Acme'),($2,'Beta'),($3,'SinModulo')`,[orgA,orgB,orgC]);
await db.query(`insert into organization_memberships values($1,$2,'admin',true),($1,$3,'supervisor',true),($1,$4,'learner',true),($1,$5,'learner',true),($6,$7,'admin',true),($8,$9,'admin',true)`,[orgA,adminA,supA,empA,empA2,orgB,adminB,orgC,noModule]);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261107090000_commercial_modules_entitlements.sql',import.meta.url),'utf8'));
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261108090000_time_tracking_module.sql',import.meta.url),'utf8'));
await db.exec(`grant select on all tables in schema public to authenticated;`);// emula grants por defecto de lectura; RLS restringe

// Activación por contrato (sin precio): A y B contratan; C no.
for(const o of [orgA,orgB])await db.query(`insert into organization_module_subscriptions(organization_id,module_key,source,status,current_period_end) values($1,'time_tracking','contract','active',now()+interval '30 days')`,[o]);
for(const o of [orgA,orgB,orgC])await db.query(`select commercial_recompute_entitlements($1,'test')`,[o]);

async function as(uid,sql,args=[]){await db.exec('begin');try{await db.query(`select set_config('request.jwt.uid',$1,true)`,[uid??'']);await db.exec('set local role authenticated');const r=await db.query(sql,args);await db.exec('commit');return r.rows;}catch(e){await db.exec('rollback');throw e;}}
const fails=async(p,re)=>{let err;try{await p;}catch(e){err=e;}assert.ok(err,'debía fallar');if(re)assert.match(String(err.message),re);};

// --- Datos base (service_role / superusuario) ---
const [{id:branchA}]=(await db.query(`insert into tt_branches(organization_id,code,name,timezone,currency) values($1,'CDMX','Matriz','America/Mexico_City','MXN') returning id`,[orgA])).rows;
const [{id:eA}]=(await db.query(`insert into tt_employees(organization_id,user_id,employee_number,display_name,branch_id,hourly_rate_cents) values($1,$2,'E-1','Ana',$3,6000) returning id`,[orgA,empA,branchA])).rows;
const [{id:eA2}]=(await db.query(`insert into tt_employees(organization_id,user_id,employee_number,display_name,branch_id) values($1,$2,'E-2','Beto',$3) returning id`,[orgA,empA2,branchA])).rows;
const [{id:eB}]=(await db.query(`insert into tt_employees(organization_id,employee_number,display_name) values($1,'E-1','Carla') returning id`,[orgB])).rows;
const [{id:period}]=(await db.query(`insert into tt_payroll_periods(organization_id,starts_on,ends_on) values($1,'2026-11-01','2026-11-15') returning id`,[orgA])).rows;
const [{id:sess}]=(await db.query(`insert into tt_work_sessions(organization_id,employee_id,period_id,state,clock_in_utc,clock_out_utc) values($1,$2,$3,'COMPLETED','2026-11-04T15:00Z','2026-11-05T00:00Z') returning id`,[orgA,eA,period])).rows;
const hash='a'.repeat(64);
const [{id:punch}]=(await db.query(`insert into tt_time_punches_raw(organization_id,employee_id,work_session_id,client_punch_id,punch_type,recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict) values($1,$2,$3,'client-0001','CLOCK_IN','2026-11-04T15:00Z',-360,'America/Mexico_City',$4,'ACCEPTED') returning id`,[orgA,eA,sess,hash])).rows;
const [{id:tc}]=(await db.query(`insert into tt_calculated_timecards(organization_id,employee_id,work_session_id,period_id,work_date_local,day_type,worked_minutes,regular_minutes,overtime_minutes,currency,policy_snapshot,engine_version) values($1,$2,$3,$4,'2026-11-04','DAY',540,480,60,'MXN','{}','test') returning id`,[orgA,eA,sess,period])).rows;
await db.query(`insert into tt_timecard_pay_buckets(organization_id,timecard_id,bucket,minutes,multiplier,amount_cents) values($1,$2,'REGULAR',480,1,48000)`,[orgA,tc]);
const [{id:exc}]=(await db.query(`insert into tt_attendance_exceptions(organization_id,employee_id,work_session_id,timecard_id,exception_type,severity,occurred_at_utc) values($1,$2,$3,$4,'UNAPPROVED_OVERTIME','MEDIUM','2026-11-05T00:00Z') returning id`,[orgA,eA,sess,tc])).rows;

// --- Gating por módulo ---
assert.equal((await as(empA,`select has_module_access($1,'time_tracking') ok`,[orgA]))[0].ok,true);
assert.equal((await as(noModule,`select has_module_access($1,'time_tracking') ok`,[orgC]))[0].ok,false);
assert.deepEqual((await as(noModule,`select tt_my_context($1) c`,[orgC]))[0].c,{role:null,employee_id:null});
assert.deepEqual((await as(empA,`select tt_my_context($1) c`,[orgA]))[0].c,{role:'learner',employee_id:eA});
assert.equal((await as(supA,`select tt_my_context($1) c`,[orgA]))[0].c.role,'supervisor');

// --- RLS: aislamiento entre empresas y entre empleados ---
assert.equal((await as(empA,`select id from tt_employees`)).length,1,'el empleado solo se ve a sí mismo');
assert.equal((await as(supA,`select id from tt_employees`)).length,2,'el supervisor ve a su empresa');
assert.equal((await as(adminB,`select id from tt_employees`)).map(r=>r.id).join(),eB,'B no ve a A');
assert.equal((await as(empA2,`select id from tt_time_punches_raw`)).length,0,'otro empleado no ve marcas ajenas');
assert.equal((await as(empA,`select id from tt_time_punches_raw`)).length,1);
assert.equal((await as(empA,`select id from tt_timecard_pay_buckets`)).length,1);
assert.equal((await as(empA2,`select id from tt_timecard_pay_buckets`)).length,0);
assert.equal((await as(empA,`select id from tt_punch_audit_logs`)).length,0);

// --- Escrituras de cliente ---
await fails(as(empA,`insert into tt_time_punches_raw(organization_id,employee_id,client_punch_id,punch_type,recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict) values($1,$2,'client-9999','CLOCK_IN',now(),-360,'UTC',$3,'ACCEPTED')`,[orgA,eA,hash]));
await fails(as(empA,`update tt_attendance_exceptions set resolution='EXCUSED',resolved_at=now() where id=$1`,[exc]));
await fails(as(empA,`insert into tt_branches(organization_id,code,name,timezone,currency) values($1,'X','Sucursal','UTC','MXN')`,[orgA]));
await as(adminA,`insert into tt_branches(organization_id,code,name,timezone,currency) values($1,'GDL','Guadalajara','America/Mexico_City','MXN')`,[orgA]);
await fails(as(adminB,`insert into tt_branches(organization_id,code,name,timezone,currency) values($1,'GDL2','Intrusa','UTC','MXN')`,[orgA]));
await fails(as(noModule,`insert into tt_branches(organization_id,code,name,timezone,currency) values($1,'C1','SinModulo','UTC','MXN')`,[orgC]),/row-level security/);
await fails(as(adminA,`update tt_payroll_periods set status='LOCKED',locked_at=now() where id=$1`,[period]));
await fails(as(adminA,`select tt_lock_payroll_period($1,$2,null)`,[period,adminA]),/permission denied/);

// --- Append-only (incluso para service_role/superusuario) ---
await fails(db.query(`update tt_time_punches_raw set recorded_at_utc=now() where id=$1`,[punch]),/APPEND_ONLY/);
await fails(db.query(`delete from tt_time_punches_raw where id=$1`,[punch]),/APPEND_ONLY/);
await db.query(`insert into tt_punch_audit_logs(organization_id,entity,entity_id,action) values($1,'PUNCH',$2,'TEST')`,[orgA,punch]);
await fails(db.query(`delete from tt_punch_audit_logs`),/APPEND_ONLY/);
await fails(db.query(`insert into tt_time_punches_raw(organization_id,employee_id,client_punch_id,punch_type,recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict) values($1,$2,'client-0001','CLOCK_IN',now(),-360,'UTC',$3,'ACCEPTED')`,[orgA,eA,hash]),/duplicate key/);

// --- Una sola sesión abierta; sin traslapes de turnos ---
await db.query(`insert into tt_work_sessions(organization_id,employee_id,state) values($1,$2,'WORKING')`,[orgA,eA2]);
await fails(db.query(`insert into tt_work_sessions(organization_id,employee_id,state) values($1,$2,'ON_MEAL')`,[orgA,eA2]),/duplicate key/);
await db.query(`insert into tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc) values($1,$2,'2026-11-06T15:00Z','2026-11-07T00:00Z')`,[orgA,eA]);
await fails(db.query(`insert into tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc) values($1,$2,'2026-11-06T20:00Z','2026-11-07T02:00Z')`,[orgA,eA]),/SHIFT_OVERLAP/);
// Composite FK: no se puede asignar un empleado de otra empresa.
await fails(db.query(`insert into tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc) values($1,$2,'2026-11-06T15:00Z','2026-11-07T00:00Z')`,[orgA,eB]),/foreign key/);
// Asignación de política: nivel y destino deben coincidir.
const [{id:pol}]=(await db.query(`insert into tt_attendance_policies(organization_id,name,base_preset) values($1,'LFT','MX_LFT') returning id`,[orgA])).rows;
await fails(db.query(`insert into tt_policy_assignments(organization_id,policy_id,level,employee_id) values($1,$2,'BRANCH',$3)`,[orgA,pol,eA]),/check constraint/);
await db.query(`insert into tt_policy_assignments(organization_id,policy_id,level,employee_id) values($1,$2,'EMPLOYEE',$3)`,[orgA,pol,eA]);
await db.query(`update tt_attendance_policies set name='LFT v2' where id=$1`,[pol]);
assert.equal((await db.query(`select version from tt_attendance_policies where id=$1`,[pol])).rows[0].version,2);

// --- Cierre de periodo ---
await fails(db.query(`select tt_lock_payroll_period($1,$2,null)`,[period,adminA]),/PENDING_ITEMS:1:1/);
await fails(db.query(`select tt_lock_payroll_period($1,$2,'corto')`,[period,adminA]),/OVERRIDE_REASON_TOO_SHORT/);
await db.query(`update tt_attendance_exceptions set resolution='APPROVED_PAID',resolved_at=now(),resolved_by=$2 where id=$1`,[exc,supA]);
await db.query(`insert into tt_employee_period_signoffs(period_id,employee_id,organization_id,status,supervisor_id,supervisor_approved_at) values($1,$2,$3,'SUPERVISOR_APPROVED',$4,now())`,[period,eA,orgA,supA]);
const locked=(await db.query(`select tt_lock_payroll_period($1,$2,null) r`,[period,adminA])).rows[0].r;
assert.deepEqual(locked,{pending_exceptions:0,unsigned_employees:0});
await fails(db.query(`update tt_calculated_timecards set worked_minutes=1 where id=$1`,[tc]),/PERIOD_LOCKED/);
await fails(db.query(`insert into tt_timecard_pay_buckets(organization_id,timecard_id,bucket,minutes,multiplier) values($1,$2,'OVERTIME_200',60,2)`,[orgA,tc]),/PERIOD_LOCKED/);
await fails(db.query(`delete from tt_calculated_timecards where id=$1`,[tc]),/PERIOD_LOCKED/);
await fails(db.query(`select tt_lock_payroll_period($1,$2,null)`,[period,adminA]),/ALREADY_LOCKED/);
await db.query(`select tt_mark_period_exported($1,$2,$3)`,[period,adminA,'b'.repeat(64)]);
assert.equal((await db.query(`select status from tt_payroll_periods where id=$1`,[period])).rows[0].status,'EXPORTED');
assert.ok((await as(adminA,`select action from tt_punch_audit_logs where entity='PERIOD' order by id`)).map(r=>r.action).join()==='LOCK,EXPORT');

// --- Revocación del derecho: el acceso desaparece ---
await db.query(`update organization_module_subscriptions set status='canceled' where organization_id=$1 and module_key='time_tracking'`,[orgB]);
await db.query(`select commercial_recompute_entitlements($1,'test')`,[orgB]);
assert.equal((await as(adminB,`select id from tt_employees`)).length,0,'sin derecho no hay lectura');
// Verified branch filtering uses accepted original punches before count and paging.
for(const file of ['20261111150000_presence_shield.sql','20261126093253_tt_report_verified_branch.sql']){
 await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
}
const proofSql=`insert into tt_presence_shield_evidence(organization_id,branch_id,employee_id,client_punch_id,result,reason,
 radius_meters,recorded_at_utc,review_status,reviewed_at,reviewed_by)
 values($1,$2,$3,$4,$5,'TEST_PROOF',50,$6,
 case when $5='PROVISIONAL' then 'CONFIRMED' else 'NONE' end,
 case when $5='PROVISIONAL' then now() end,case when $5='PROVISIONAL' then $7::uuid end)`;
await db.query(proofSql,[orgA,branchA,eA,'client-0001','VERIFIED','2026-11-04T15:00Z',adminA]);
for(const [day,result,offline,mismatch,duplicate,source] of [
 ['06','PROVISIONAL',false,false,false,'DEVICE'],
 ['07','VERIFIED',true,false,false,'DEVICE'],
 ['08','VERIFIED',false,true,false,'DEVICE'],
 ['09','VERIFIED',false,false,true,'DEVICE'],
 ['10','VERIFIED',false,false,false,'CORRECTION'],
 ['11','VERIFIED',false,false,false,'KIOSK'],
]){
 const date='2026-11-'+day;
 const stamp=date+'T15:00Z';
 const [{id:session}]=(await db.query(`insert into tt_work_sessions(organization_id,employee_id,state,clock_in_utc)
  values($1,$2,'COMPLETED',$3) returning id`,[orgA,eA,stamp])).rows;
 await db.query(`insert into tt_calculated_timecards(organization_id,employee_id,work_session_id,work_date_local,day_type,
  worked_minutes,regular_minutes,overtime_minutes,currency,policy_snapshot,engine_version)
  values($1,$2,$3,$4,'DAY',480,480,0,'MXN','{}','test')`,[orgA,eA,session,date]);
 const rawSql=`insert into tt_time_punches_raw(organization_id,employee_id,work_session_id,client_punch_id,punch_type,
  recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict,is_offline_sync,source)
  values($1,$2,$3,$4,'CLOCK_IN',$5,-360,'America/Mexico_City',$6,'ACCEPTED',$7,$8)`;
 await db.query(rawSql,[orgA,eA,session,'entry-'+day,stamp,hash,offline,source]);
 if(duplicate)await db.query(rawSql,[orgA,eA,session,'other-'+day,stamp,hash,false,'DEVICE']);
 await db.query(proofSql,[orgA,branchA,eA,'entry-'+day,result,mismatch?date+'T16:00Z':stamp,adminA]);
}
const filterArgs=[orgA,branchA,'2026-11-01','2026-11-30'];
const filterSql=`select work_date_local::text as date from public.tt_report_verified_branch($1,$2,$3,$4) order by date`;
assert.deepEqual((await db.query(filterSql,filterArgs)).rows,[{date:'2026-11-04'},{date:'2026-11-11'}]);
assert.deepEqual((await db.query(filterSql,[orgB,...filterArgs.slice(1)])).rows,[]);
assert.deepEqual((await db.query(filterSql,[orgA,U(),...filterArgs.slice(2)])).rows,[]);
assert.deepEqual((await db.query(filterSql,[orgA,branchA,'2026-11-01','2027-02-01'])).rows,[]);
await fails(as(adminA,filterSql,filterArgs),/permission denied/);
const privileges=(await db.query(`select
 has_function_privilege('service_role','public.tt_report_verified_branch(uuid,uuid,date,date)','execute') as service,
 has_function_privilege('anon','public.tt_report_verified_branch(uuid,uuid,date,date)','execute') as anon`)).rows[0];
assert.deepEqual(privileges,{service:true,anon:false});
// A broad client storage policy must never expose attendance archive objects.
await db.exec(`create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,anon,service_role;
 grant select,insert,update,delete on storage.objects to authenticated,anon,service_role;
 create policy fixture_open_storage on storage.objects using(true) with check(true);`);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261126101500_attendance_report_archive_storage.sql',import.meta.url),'utf8'));
await db.exec(`insert into storage.objects values('attendance-report-archives','synthetic/manifest.json'),('other-bucket','synthetic');`);
assert.deepEqual((await as(adminA,`select bucket_id from storage.objects`)).map(row=>row.bucket_id),['other-bucket']);
await fails(as(adminA,`insert into storage.objects values('attendance-report-archives','denied')`),/row-level security/);
await db.exec('begin; set local role anon;');
assert.deepEqual((await db.query(`select bucket_id from storage.objects`)).rows.map(row=>row.bucket_id),['other-bucket']);
await db.exec('rollback; begin; set local role service_role;');
assert.equal((await db.query(`select count(*)::integer as n from storage.objects where bucket_id='attendance-report-archives'`)).rows[0].n,1);
await db.exec('rollback;');
const archiveBucket=(await db.query(`select public,file_size_limit::integer as size from storage.buckets where id='attendance-report-archives'`)).rows[0];
assert.deepEqual(archiveBucket,{public:false,size:8388608});
// The attendance worker needs a current lease. Its capture is stable across later source edits and retries.
await db.exec(`create table public.ops_jobs(id uuid primary key,kind text,state text,lease uuid,lease_until timestamptz,payload jsonb,created_by uuid);
 grant usage on schema codezero_private to service_role;
 grant select,update on public.ops_jobs to service_role;
 alter role service_role bypassrls;
 grant select on public.tt_calculated_timecards, public.tt_employees, public.tt_departments, public.tt_work_sessions,
   public.tt_shifts_scheduled, public.tt_branches, public.tt_time_punches_raw, public.tt_presence_shield_evidence to service_role;`);
// Set up the common completion routine and the columns it needs in this isolated fixture.
await db.exec(`alter table public.ops_jobs add column attempts integer default 1, add column max_attempts integer default 5,
 add column last_error text, add column result jsonb, add column run_after timestamptz, add column finished_at timestamptz;
 create table public.ops_job_attempts(job_id uuid,attempt integer,ok boolean,error text,duration_ms integer);
 grant insert on public.ops_job_attempts to service_role;`);
const opsSql=fs.readFileSync(new URL('../supabase/migrations/20261022120000_integrations_notifications.sql',import.meta.url),'utf8');
await db.exec(opsSql.slice(opsSql.indexOf('create function public.ops_finish('),opsSql.indexOf('create function public.ops_staff_allowed(')));
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261124090000_tt_rotation_plans.sql',import.meta.url),'utf8'));
await db.exec(`alter table public.organization_memberships add column reports_to uuid;
 create table public.organization_team_members(organization_id uuid,team_id uuid,user_id uuid,primary key(organization_id,team_id,user_id));
 grant select on public.organization_memberships,public.organization_team_members,public.tt_attendance_exceptions to service_role;`);
const teamA=U(),teamB=U();
await db.query('update public.organization_memberships set reports_to=$3 where organization_id=$1 and user_id=$2',[orgA,empA,supA]);
await db.query('insert into public.organization_team_members values($1,$2,$3),($4,$5,$6)',[orgA,teamA,empA,orgB,teamB,adminB]);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261126103000_attendance_report_snapshots.sql',import.meta.url),'utf8'));
const [{id:rotationA}]=(await db.query(`insert into public.tt_rotation_plans(organization_id,name,anchor_date,patterns)
 values($1,'Rotación sintética','2026-11-01','[{}]') returning id`,[orgA])).rows;
const [{id:rotationB}]=(await db.query(`insert into public.tt_rotation_plans(organization_id,name,anchor_date,patterns)
 values($1,'Rotación sintética','2026-11-01','[{}]') returning id`,[orgB])).rows;
// Solicitudes de la rotación: solo supervisión de la empresa, solo integrantes activos y sin fechas previas al arranque.
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261222100000_tt_rotation_requests.sql',import.meta.url),'utf8'));
await db.query(`insert into public.tt_rotation_members(organization_id,plan_id,employee_id,start_offset,position) values($1,$2,$3,0,0),($4,$5,$6,0,0)`,[orgA,rotationA,eA,orgB,rotationB,eB]);
const requestSql=`insert into public.tt_rotation_requests(organization_id,plan_id,employee_id,request_date,request_type) values($1,$2,$3,$4,$5)`;
await as(supA,requestSql,[orgA,rotationA,eA,'2026-11-12','EMERGENCY']);
await fails(as(supA,requestSql,[orgA,rotationA,eA,'2026-11-12','EMERGENCY']),/duplicate/);
await fails(as(supA,requestSql,[orgA,rotationA,eA,'2026-11-12','OTHER']),/check/);
await fails(as(supA,requestSql,[orgA,rotationA,eA,'2026-10-31','PERMISSION']),/row-level security/);
await fails(as(supA,requestSql,[orgA,rotationA,eA2,'2026-11-12','PERMISSION']),/row-level security/);
await fails(as(empA,requestSql,[orgA,rotationA,eA,'2026-11-13','PERMISSION']),/row-level security/);
await fails(as(adminB,requestSql,[orgA,rotationA,eA,'2026-11-13','PERMISSION']),/row-level security/);
const seen=async uid=>(await as(uid,'select id from public.tt_rotation_requests')).length;
assert.deepEqual([await seen(supA),await seen(adminA),await seen(empA),await seen(adminB)],[1,1,0,0]);
const removed=async uid=>(await as(uid,'delete from public.tt_rotation_requests returning id')).length;
assert.deepEqual([await removed(empA),await removed(adminB),await removed(supA)],[0,0,1]);
await fails(as(supA,`update public.tt_rotation_requests set request_type='VACATION'`),/permission denied/);
const [{id:rotationShift}]=(await db.query(`insert into public.tt_shifts_scheduled
 (organization_id,employee_id,rotation_plan_id,start_utc,end_utc)
 values($1,$2,$3,'2026-11-11T15:00Z','2026-11-11T23:00Z') returning id`,[orgA,eA,rotationA])).rows;
await db.query(`update public.tt_work_sessions set scheduled_shift_id=$1
 where id=(select work_session_id from public.tt_calculated_timecards
 where organization_id=$2 and work_date_local='2026-11-11')`,[rotationShift,orgA]);
const job=U(), lease=U();
const payload={organizationId:orgA,from:"2026-11-01",to:"2026-11-30",verifiedBranchId:branchA};
await db.query(`insert into public.ops_jobs values($1,'attendance.report','running',$2,now()+interval '4 minutes',$3,$4)`,[job,lease,payload,adminA]);
const capture=`select public.tt_capture_report_snapshot($1,$2) as count`;
await fails(db.query(capture,[job,U()]),/ATTENDANCE_REPORT_LEASE_LOST/);
await fails(as(adminA,capture,[job,lease]),/permission denied/);
await db.exec('begin; set local role service_role;');
assert.equal((await db.query(capture,[job,lease])).rows[0].count,2);
await db.exec('commit;');
const snapshotQuery=`select ordinal,row_data from public.tt_report_snapshot_rows where job_id=$1 order by ordinal`;
const snapshot=(await db.query(snapshotQuery,[job])).rows;
assert.deepEqual(snapshot.map(row=>[row.ordinal,row.row_data.workDate,row.row_data.entryPresence]),[
 [1,"2026-11-04","VERIFIED"],[2,"2026-11-11","VERIFIED"],
]);
for(const [employeeNumber,rotationPlanId,expected] of [
 ['E-1',rotationA,1],['E-2',rotationA,0],['E-1',rotationB,0],
]){
 const scopedJob=U();
 await db.query(`insert into public.ops_jobs values($1,'attendance.report','running',$2,now()+interval '4 minutes',$3,$4)`,
  [scopedJob,lease,{...payload,employeeNumber,rotationPlanId},adminA]);
 assert.equal((await db.query(capture,[scopedJob,lease])).rows[0].count,expected);
 const selected=(await db.query(snapshotQuery,[scopedJob])).rows;
 assert.deepEqual(selected.map(row=>row.row_data.workDate),expected ? ['2026-11-11'] : []);
}
const assignmentSql=`select work_date_local::text as date from public.tt_report_assignment_scope($1,$2,$3,$4,$5,$6) order by date`;
const assignmentArgs=[orgA,payload.from,payload.to,supA,teamA,branchA];
const assignmentRows=[{date:'2026-11-04'},{date:'2026-11-11'}];
await fails(as(adminA,assignmentSql,assignmentArgs),/permission denied/);
assert.deepEqual((await db.query(assignmentSql,assignmentArgs)).rows,assignmentRows);
assert.deepEqual((await db.query(assignmentSql,[orgA,payload.from,payload.to,adminB,teamA,branchA])).rows,[]);
assert.deepEqual((await db.query(assignmentSql,[orgA,payload.from,payload.to,supA,teamB,branchA])).rows,[]);
await db.query(`insert into public.tt_attendance_exceptions(organization_id,employee_id,timecard_id,exception_type,severity,occurred_at_utc)
 select organization_id,employee_id,id,'LATE_ARRIVAL','LOW','2026-11-11T15:00Z'
 from public.tt_calculated_timecards where organization_id=$1 and work_date_local='2026-11-11'`,[orgA]);
const incidentSql=`select work_date_local::text as date from public.tt_report_assignment_scope($1,$2,$3,$4,$5,$6,true)`;
assert.deepEqual((await db.query(incidentSql,assignmentArgs)).rows,[{date:'2026-11-11'}]);
const incidentJob=U();
await db.query(`insert into public.ops_jobs values($1,'attendance.report','running',$2,now()+interval '4 minutes',$3,$4)`,
 [incidentJob,lease,{...payload,incidents:'PENDING'},adminA]);
assert.equal((await db.query(capture,[incidentJob,lease])).rows[0].count,1);
const assignmentJob=U();
await db.query(`insert into public.ops_jobs values($1,'attendance.report','running',$2,now()+interval '4 minutes',$3,$4)`,
 [assignmentJob,lease,{...payload,supervisorId:supA,teamId:teamA},adminA]);
await db.exec('begin; set local role service_role;');
assert.equal((await db.query(capture,[assignmentJob,lease])).rows[0].count,2);
await db.exec('commit;');
await db.query('update public.organization_memberships set active=false where organization_id=$1 and user_id=$2',[orgA,supA]);
assert.deepEqual((await db.query(assignmentSql,assignmentArgs)).rows,[]);
assert.equal((await db.query(capture,[assignmentJob,lease])).rows[0].count,2);
await db.query('update public.organization_memberships set active=true where organization_id=$1 and user_id=$2',[orgA,supA]);
assert.equal(snapshot[0].row_data.employeeName,'Ana');
assert.equal(snapshot[0].row_data.verifiedBranch,'Matriz');
assert.equal(snapshot[0].row_data.entryTimezone,'America/Mexico_City');
assert.equal(snapshot[0].row_data.exitCapturedAt,null);
for(const key of ['latitude','longitude','challengeToken','biometric_ref','ip_address'])
 assert.equal(Object.hasOwn(snapshot[0].row_data,key),false);
await fails(as(adminA,snapshotQuery,[job]),/permission denied/);
await db.query(`update public.tt_employees set display_name='Edited' where id=$1`,[eA]);
await db.query(`update public.tt_calculated_timecards set worked_minutes=1 where organization_id=$1 and work_date_local='2026-11-11'`,[orgA]);
const nextLease=U();
await db.query(`update public.ops_jobs set lease=$2 where id=$1`,[job,nextLease]);
assert.equal((await db.query(capture,[job,nextLease])).rows[0].count,2);
assert.deepEqual((await db.query(snapshotQuery,[job])).rows,snapshot);
await db.query('update organization_memberships set active=false where organization_id=$1 and user_id=$2',[orgA,adminA]);
await fails(db.query(capture,[job,nextLease]),/ATTENDANCE_REPORT_PERMISSION_REVOKED/);
await db.query('update organization_memberships set active=true where organization_id=$1 and user_id=$2',[orgA,adminA]);
await fails(db.query(capture,[job,lease]),/ATTENDANCE_REPORT_LEASE_LOST/);

const tenantJob=U();
await db.query(`insert into public.ops_jobs values($1,'attendance.report','running',$2,now()+interval '4 minutes',$3,$4)`,
 [tenantJob,lease,{...payload,organizationId:orgB},adminB]);
await fails(db.query(capture,[tenantJob,lease]),/ATTENDANCE_REPORT_PERMISSION_REVOKED/);
await db.query("update organization_module_subscriptions set status='active' where organization_id=$1 and module_key='time_tracking'",[orgB]);
await db.query("select commercial_recompute_entitlements($1,'test')",[orgB]);
assert.equal((await db.query(capture,[tenantJob,lease])).rows[0].count,0);
assert.equal((await db.query(capture,[tenantJob,lease])).rows[0].count,0);
assert.deepEqual((await db.query(snapshotQuery,[tenantJob])).rows,[]);
const badJob=U();
await db.query(`insert into public.ops_jobs values($1,'attendance.report','running',$2,now()+interval '4 minutes',$3,$4)`,
 [badJob,lease,{...payload,to:'2027-06-01'},adminA]);
await fails(db.query(capture,[badJob,lease]),/ATTENDANCE_REPORT_INVALID_SCOPE/);
assert.equal((await db.query(`select count(*)::integer as n from public.tt_report_snapshots where job_id=$1`,[badJob])).rows[0].n,0);
const {exportAttendanceSnapshot}=await import('../lib/time-tracking/attendance-snapshot-export.mjs');
const exportedFiles=new Map();
await db.exec('begin; set local role service_role;');
const {manifest,manifestSha256,manifestBytes}=await exportAttendanceSnapshot({
 format:'csv',
 expectedRows:(await db.query(capture,[job,nextLease])).rows[0].count,
 readPage:async(after,limit)=>(await db.query(
  'select ordinal,row_data from public.tt_report_snapshot_rows where job_id=$1 and ordinal>$2 order by ordinal limit $3',
  [job,after,limit])).rows,
 store:{putVerified:async(name,bytes)=>exportedFiles.set(name,bytes)},
});
await db.exec('commit;');
assert.equal(manifest.rowCount,2);
assert.match(exportedFiles.get('asistencia-001.csv').toString(),/"Ana".*"2026-11-11".*"480"/);
assert.equal(exportedFiles.has('manifest.json'),true);
const published={leaseId:nextLease,format:'csv',rowCount:manifest.rowCount,partCount:manifest.parts.length,manifestSha256,manifestBytes};
const finishReport=`select public.tt_finish_report_job($1,$2,true,null,true,$3::jsonb,1) as state`;
await fails(as(adminA,finishReport,[job,nextLease,published]),/permission denied/);
assert.equal((await db.query(finishReport,[job,lease,published])).rows[0].state,'lease_lost');
await db.query(`update public.ops_jobs set lease_until=clock_timestamp()-interval '1 second' where id=$1`,[job]);
assert.equal((await db.query(finishReport,[job,nextLease,published])).rows[0].state,'lease_lost');
await db.query(`update public.ops_jobs set lease_until=clock_timestamp()+interval '1 minute' where id=$1`,[job]);
await db.exec('begin; set local role service_role;');
assert.equal((await db.query(finishReport,[job,nextLease,published])).rows[0].state,'succeeded');
await db.exec('commit;');
assert.equal((await db.query('select count(*)::integer as n from public.ops_job_attempts where job_id=$1',[job])).rows[0].n,1);
const finalJob=U(), retryJob=U(), activeJob=U(), otherJob=U();
await db.query(`insert into public.ops_jobs(id,kind,state,lease,lease_until,payload,attempts,max_attempts) values
 ($1,'attendance.report','running',$5,now()-interval '1 minute',$6,3,3),
 ($2,'attendance.report','running',$5,now()-interval '1 minute',$6,2,3),
 ($3,'attendance.report','running',$5,now()+interval '1 minute',$6,3,3),
 ($4,'finance.daily','running',$5,now()-interval '1 minute',$6,3,3)`,
 [finalJob,retryJob,activeJob,otherJob,lease,payload]);
const expireReports='select public.tt_expire_report_jobs() as count';
await fails(as(adminA,expireReports),/permission denied/);
await db.exec('begin; set local role service_role;');
assert.equal((await db.query(expireReports)).rows[0].count,1);
assert.equal((await db.query(expireReports)).rows[0].count,0);
await db.exec('commit;');
assert.equal((await db.query(finishReport,[finalJob,lease,published])).rows[0].state,'lease_lost');
const finalState=(await db.query('select state,last_error,lease,result from public.ops_jobs where id=$1',[finalJob])).rows[0];
assert.deepEqual(finalState,{state:'dead',last_error:'ATTENDANCE_REPORT_FINAL_LEASE_EXPIRED',lease:null,result:null});
assert.deepEqual((await db.query('select attempt,ok,error from public.ops_job_attempts where job_id=$1',[finalJob])).rows,[
 {attempt:3,ok:false,error:'ATTENDANCE_REPORT_FINAL_LEASE_EXPIRED'},
]);
assert.equal((await db.query("select count(*)::integer as n from public.ops_jobs where id=any($1::uuid[]) and state='running'",[[retryJob,activeJob,otherJob]])).rows[0].n,3);
// Daily dashboard metrics follow the organization's local day, including a 25-hour DST day.
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261126165804_tt_dashboard_daily_metrics.sql',import.meta.url),'utf8'));
await db.exec(`grant select on public.tt_organization_settings,public.tt_attendance_exceptions,public.tt_open_shifts,public.tt_correction_requests to service_role;`);
await db.query(`insert into public.tt_organization_settings(organization_id,default_timezone) values($1,'America/New_York')
 on conflict(organization_id) do update set default_timezone=excluded.default_timezone`,[orgA]);
await db.query(`insert into public.tt_attendance_exceptions(organization_id,employee_id,exception_type,severity,occurred_at_utc)
 values($1,$2,'LATE_ARRIVAL','LOW','2026-11-01T04:00Z'),
  ($1,$2,'LATE_ARRIVAL','LOW','2026-11-02T04:30Z'),
  ($1,$3,'LATE_ARRIVAL','LOW','2026-11-01T03:59Z'),
  ($1,$3,'LATE_ARRIVAL','LOW','2026-11-02T05:00Z'),
  ($4,$5,'LATE_ARRIVAL','LOW','2026-11-01T12:00Z')`,[orgA,eA,eA2,orgB,eB]);
await db.query(`insert into public.tt_attendance_exceptions
 (organization_id,employee_id,exception_type,severity,occurred_at_utc,resolution,resolved_at)
 values($1,$2,'LATE_ARRIVAL','LOW','2026-11-01T18:00Z','EXCUSED','2026-11-01T19:00Z')`,[orgA,eA2]);
for(const [employee,reason,state,hour] of [
 [eA,'ABSENCE','AWARDED',11],[eA,'NO_SHOW','EXPIRED',13],[eA2,'ABSENCE','CANCELLED',15],[eA2,'MANUAL','OPEN',17],
]){
 const start='2026-11-01T'+hour+':00Z', end='2026-11-01T'+(hour+1)+':00Z';
 const [{id}]=(await db.query(`insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc)
 values($1,$2,$3,$4) returning id`,[orgA,employee,start,end])).rows;
 await db.query(`insert into public.tt_open_shifts(organization_id,origin_shift_id,start_utc,end_utc,reason,status)
 values($1,$2,$3,$4,$5,$6)`,[orgA,id,start,end,reason,state]);
}
const dailySql=`select local_day::text,time_zone,late_people::integer,absence_coverage_people::integer
 from public.tt_dashboard_daily_metrics($1,$2,$3)`;
const dailyArgs=[orgA,adminA,'2026-11-01T17:00Z'];
await fails(as(adminA,dailySql,dailyArgs),/permission denied/);
await fails(db.query(dailySql,[orgA,supA,dailyArgs[2]]),/ATTENDANCE_DASHBOARD_FORBIDDEN/);
await fails(db.query(dailySql,[orgA,adminB,dailyArgs[2]]),/ATTENDANCE_DASHBOARD_FORBIDDEN/);
await db.exec('begin; set local role service_role;');
assert.deepEqual((await db.query(dailySql,dailyArgs)).rows,[
 {local_day:'2026-11-01',time_zone:'America/New_York',late_people:1,absence_coverage_people:1},
]);
await db.exec('commit;');
const dailyScopeSql=`select late_people::integer,absence_coverage_people::integer
 from public.tt_dashboard_daily_metrics($1,$2,$3,$4,$5,$6,$7)`;
const [{id:dailyDept}]=(await db.query(`insert into public.tt_departments(organization_id,name) values($1,'Operaciones sintéticas') returning id`,[orgA])).rows;
await db.query('update public.tt_employees set department_id=$1 where organization_id=$2 and id=$3',[dailyDept,orgA,eA]);
const dailyScopeArgs=[...dailyArgs,branchA,dailyDept,teamA,supA];
assert.deepEqual((await db.query(dailyScopeSql,dailyScopeArgs)).rows,[{late_people:1,absence_coverage_people:1}]);
assert.deepEqual((await db.query(dailyScopeSql,[...dailyArgs,branchA,null,teamB,supA])).rows,[{late_people:0,absence_coverage_people:0}]);
assert.deepEqual((await db.query(dailyScopeSql,[...dailyArgs,branchA,null,teamA,adminB])).rows,[{late_people:0,absence_coverage_people:0}]);
assert.deepEqual((await db.query(dailyScopeSql,[...dailyArgs,U(),null,teamA,supA])).rows,[{late_people:0,absence_coverage_people:0}]);
assert.deepEqual((await db.query(dailyScopeSql,[...dailyArgs,branchA,U(),teamA,supA])).rows,[{late_people:0,absence_coverage_people:0}]);

await db.query(`insert into public.tt_work_sessions(organization_id,employee_id,state,clock_in_utc)
 values($1,$2,'ON_BREAK','2026-11-01T12:00Z')`,[orgA,eA]);
await db.query(`insert into public.tt_correction_requests(organization_id,employee_id,requested_type,requested_at_utc,reason_code,requested_by)
 values($1,$2,'CLOCK_IN','2026-11-01T12:00Z','FORGOT_PUNCH',$3)`,[orgA,eA,empA]);
const [{id:dailyOrigin}]=(await db.query(`insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc)
 values($1,$2,'2026-11-01T19:00Z','2026-11-01T20:00Z') returning id`,[orgA,eA])).rows;
await db.query(`insert into public.tt_open_shifts(organization_id,origin_shift_id,start_utc,end_utc,reason)
 values($1,$2,'2026-11-01T19:00Z','2026-11-01T20:00Z','ABSENCE')`,[orgA,dailyOrigin]);
await db.query(`insert into public.tt_open_shifts(organization_id,start_utc,end_utc,reason)
 values($1,'2026-11-01T20:00Z','2026-11-01T21:00Z','MANUAL')`,[orgA]);
const [{id:overnightShift}]=(await db.query(`insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc)
 values($1,$2,'2026-11-01T02:00Z','2026-11-01T06:00Z') returning id`,[orgA,eA])).rows;
const [{id:overnightSession}]=(await db.query(`insert into public.tt_work_sessions
 (organization_id,employee_id,scheduled_shift_id,state,clock_in_utc,clock_out_utc)
 values($1,$2,$3,'COMPLETED','2026-11-01T02:00Z','2026-11-01T06:00Z') returning id`,[orgA,eA,overnightShift])).rows;
await db.query(`insert into public.tt_time_punches_raw(organization_id,employee_id,work_session_id,client_punch_id,punch_type,
 recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict)
 values($1,$2,$3,'overnight-coverage','CLOCK_IN','2026-11-01T02:00Z',-240,'America/New_York',$4,'ACCEPTED')`,[orgA,eA,overnightSession,hash]);
await db.query(`insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,status)
 values($1,$2,'2026-11-01T07:00Z','2026-11-01T08:00Z','CANCELLED'),
 ($1,$2,'2026-11-01T00:00Z','2026-11-01T01:00Z','SCHEDULED')`,[orgA,eA]);
// A session can exist before its punch persists. It must not count as an accepted entry.
await db.query(`update public.tt_work_sessions session set scheduled_shift_id=scheduled.id
 from public.tt_shifts_scheduled scheduled
 where session.organization_id=$1 and session.employee_id=$2 and session.state='ON_BREAK'
   and scheduled.organization_id=session.organization_id and scheduled.employee_id=session.employee_id
   and scheduled.start_utc='2026-11-01T11:00Z'`,[orgA,eA]);
const coverageSql=`select shifts_started_today::integer,shifts_with_entry_today::integer,
 shifts_without_entry_today::integer,shifts_upcoming_today::integer,
 shifts_in_progress_without_entry::integer,shifts_ended_without_entry::integer
 from public.tt_dashboard_daily_metrics($1,$2,$3,$4,$5,$6,$7)`;
await db.exec('begin; set local role service_role;');
assert.deepEqual((await db.query(coverageSql,dailyScopeArgs)).rows,[
 {shifts_started_today:3,shifts_with_entry_today:1,shifts_without_entry_today:2,shifts_upcoming_today:1,
  shifts_in_progress_without_entry:0,shifts_ended_without_entry:2},
]);
const [duringShift]=(await db.query(coverageSql,[orgA,adminA,'2026-11-01T11:30Z',branchA,dailyDept,teamA,supA])).rows;
assert.equal(duringShift.shifts_in_progress_without_entry,1);
assert.equal(duringShift.shifts_ended_without_entry,0);
const [atEnd]=(await db.query(coverageSql,[orgA,adminA,'2026-11-01T12:00Z',branchA,dailyDept,teamA,supA])).rows;
assert.equal(atEnd.shifts_in_progress_without_entry,0);
assert.equal(atEnd.shifts_ended_without_entry,1);
assert.ok(Object.values((await db.query(coverageSql,[...dailyArgs,branchA,dailyDept,teamB,supA])).rows[0]).every(value=>value===0));
await db.exec('commit;');

const overviewSql=`select active_people::integer,open_sessions::integer,people_on_break::integer,
 pending_provisional::integer,pending_exceptions::integer,pending_corrections::integer,open_shifts::integer
 from public.tt_dashboard_daily_metrics($1,$2,$3,$4,$5,$6,$7)`;
await db.exec('begin; set local role service_role;');
const [scopedTotal]=(await db.query(overviewSql,dailyScopeArgs)).rows;
const [unfilteredTotal]=(await db.query(overviewSql,[...dailyArgs,null,null,null,null])).rows;
assert.equal(scopedTotal.active_people,1);
assert.equal(scopedTotal.open_sessions,1);
assert.equal(scopedTotal.people_on_break,1);
assert.equal(scopedTotal.pending_corrections,1);
assert.equal(scopedTotal.open_shifts,1);
assert.ok(unfilteredTotal.open_sessions>scopedTotal.open_sessions);
assert.ok(unfilteredTotal.open_shifts>scopedTotal.open_shifts);
const [foreignTotal]=(await db.query(overviewSql,[...dailyArgs,branchA,dailyDept,teamB,supA])).rows;
assert.ok(Object.values(foreignTotal).every(value=>value===0));
await db.exec('commit;');

const exitCoverageSql=`select shifts_with_entry_and_exit::integer,shifts_ended_without_exit::integer
 from public.tt_dashboard_daily_metrics($1,$2,$3,$4,$5,$6,$7)`;
const [{id:otherOvernightSession}]=(await db.query(`insert into public.tt_work_sessions
 (organization_id,employee_id,scheduled_shift_id,state) values($1,$2,$3,'COMPLETED') returning id`,[orgA,eA,overnightShift])).rows;
const exitPunchSql=`insert into public.tt_time_punches_raw(organization_id,employee_id,work_session_id,client_punch_id,punch_type,
 recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict)
 values($1,$2,$3,$4,'CLOCK_OUT',$5,-240,'America/New_York',$6,'ACCEPTED')`;
await db.query(exitPunchSql,[orgA,eA,otherOvernightSession,'coverage-other-exit','2026-11-01T06:00Z',hash]);
await db.query(exitPunchSql,[orgA,eA,overnightSession,'coverage-early-exit','2026-11-01T01:59Z',hash]);
assert.deepEqual((await db.query(exitCoverageSql,dailyScopeArgs)).rows,[
 {shifts_with_entry_and_exit:0,shifts_ended_without_exit:1},
]);
await db.query(exitPunchSql,[orgA,eA,overnightSession,'coverage-linked-exit','2026-11-01T06:00Z',hash]);
assert.deepEqual((await db.query(exitCoverageSql,dailyScopeArgs)).rows,[
 {shifts_with_entry_and_exit:1,shifts_ended_without_exit:0},
]);

const verifiedPeopleSql=`select verified_entry_people::integer as people
 from public.tt_dashboard_daily_metrics($1,$2,$3,$4,$5,$6,$7)`;
await db.exec('begin; set local role service_role;');
for (const [day,people] of [['04',1],['06',0],['07',0],['08',0],['09',0],['10',0],['11',1]]) {
 const args=[orgA,adminA,'2026-11-'+day+'T18:00Z',branchA,dailyDept,teamA,supA];
 assert.equal((await db.query(verifiedPeopleSql,args)).rows[0].people,people);
}
assert.equal((await db.query(verifiedPeopleSql,[orgA,adminA,'2026-11-11T18:00Z',branchA,dailyDept,teamB,supA])).rows[0].people,0);
await db.exec('commit;');

const [{id:otherVerifiedBranch}]=(await db.query(`insert into public.tt_branches(organization_id,code,name,timezone,currency)
 values($1,'CAMPO','Campo','America/New_York','MXN') returning id`,[orgA])).rows;
const [{id:otherVerifiedSession}]=(await db.query(`insert into public.tt_work_sessions(organization_id,employee_id,state)
 values($1,$2,'COMPLETED') returning id`,[orgA,eA])).rows;
await db.query(`insert into public.tt_time_punches_raw(organization_id,employee_id,work_session_id,client_punch_id,punch_type,
 recorded_at_utc,timezone_offset_minutes,iana_timezone,payload_sha256,verdict,source)
 values($1,$2,$3,'second-verified-branch','CLOCK_IN','2026-11-11T16:00Z',-300,'America/New_York',$4,'ACCEPTED','DEVICE')`,
 [orgA,eA,otherVerifiedSession,hash]);
await db.query(proofSql,[orgA,otherVerifiedBranch,eA,'second-verified-branch','VERIFIED','2026-11-11T16:00Z',adminA]);
const verifiedBranchesSql=`select verified_entry_people::integer as people,verified_entries_by_branch as branches
 from public.tt_dashboard_daily_metrics($1,$2,$3,$4,$5,$6,$7)`;
await db.exec('begin; set local role service_role;');
assert.deepEqual((await db.query(verifiedBranchesSql,[orgA,adminA,'2026-11-11T18:00Z',branchA,dailyDept,teamA,supA])).rows,[
 {people:1,branches:[{id:otherVerifiedBranch,name:'Campo',people:1},{id:branchA,name:'Matriz',people:1}]},
]);
assert.deepEqual((await db.query(verifiedBranchesSql,[orgA,adminA,'2026-11-11T18:00Z',branchA,dailyDept,teamB,supA])).rows,[
 {people:0,branches:[]},
]);
await db.exec('commit;');

// A failure after the session insert must roll back the accepted clock-in as a unit.
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261126175000_tt_atomic_clock_in.sql',import.meta.url),'utf8'));
const [{id:atomicEmployee}]=(await db.query(`insert into public.tt_employees(organization_id,employee_number,display_name)
 values($1,'TEST-ATOMIC','Atomic test') returning id`,[orgA])).rows;
const clockInSql='select public.tt_record_clock_in($1::jsonb,$2::date,null,null,$3) as session_id';
const atomicPunch={
 organization_id:orgA,employee_id:atomicEmployee,client_punch_id:'atomic-clockin-01',punch_type:'CLOCK_IN',
 recorded_at_utc:'2026-11-26T15:00:00Z',timezone_offset_minutes:-360,iana_timezone:'America/Mexico_City',
 is_offline_sync:true,is_mock_location:false,is_jailbroken:false,payload_sha256:hash,
 verdict:'ACCEPTED',flags:[],source:'DEVICE',
};
const workDate='2026-11-26';
await fails(as(adminA,clockInSql,[atomicPunch,workDate,true]),/permission denied/);
await fails(db.query(clockInSql,[{...atomicPunch,payload_sha256:'invalid'},workDate,true]),/check constraint/);
const clockInCounts=`select
 (select count(*)::integer from public.tt_work_sessions where employee_id=$1) as sessions,
 (select count(*)::integer from public.tt_time_punches_raw where employee_id=$1) as punches`;
assert.deepEqual((await db.query(clockInCounts,[atomicEmployee])).rows[0],{sessions:0,punches:0});
const [{session_id:atomicSession}]=(await db.query(clockInSql,[atomicPunch,workDate,true])).rows;
assert.deepEqual((await db.query(`select raw.work_session_id as session_id, session.state, session.requires_review,
 session.current_segment_start_utc = raw.recorded_at_utc and session.last_punch_at_utc = raw.recorded_at_utc as projected
 from public.tt_time_punches_raw raw join public.tt_work_sessions session
 on session.organization_id=raw.organization_id and session.employee_id=raw.employee_id and session.id=raw.work_session_id
 where raw.employee_id=$1`,[atomicEmployee])).rows,[
 {session_id:atomicSession,state:'WORKING',requires_review:true,projected:true},
]);
await fails(db.query(clockInSql,[atomicPunch,workDate,true]),/CLOCK_IN_ALREADY_RECORDED/);
await fails(db.query(clockInSql,[{...atomicPunch,client_punch_id:'atomic-clockin-02'},workDate,true]),/tt_sessions_one_open_uq/);
assert.deepEqual((await db.query(clockInCounts,[atomicEmployee])).rows[0],{sessions:1,punches:1});

// Restore a synthetic database copy and verify the independently retained archive objects.
const {verifyAttendanceArchive}=await import('../lib/time-tracking/attendance-archive.mjs');
const dump=await db.dumpDataDir('gzip');
await db.close();
const restored=new PGlite({loadDataDir:dump});
try {
 const [{result,state}]=(await restored.query('select result,state from public.ops_jobs where id=$1',[job])).rows;
 assert.equal(state,'succeeded');
 assert.deepEqual(result,published);
 assert.deepEqual((await restored.query(snapshotQuery,[job])).rows,snapshot);
 const recovered=await verifyAttendanceArchive(exportedFiles.get('manifest.json'),result.manifestSha256,
  async name=>exportedFiles.get(name));
 assert.equal(recovered.rowCount,result.rowCount);
 const part=exportedFiles.get(recovered.parts[0].filename);
 await assert.rejects(verifyAttendanceArchive(exportedFiles.get('manifest.json'),result.manifestSha256,
  async()=>Buffer.alloc(part.length)),/PART_HASH_MISMATCH/);
 await restored.exec('set role authenticated');
 await fails(restored.query(snapshotQuery,[job]),/permission denied/);
} finally {
 await restored.close();
}
console.log('time-tracking-db-check: OK');
