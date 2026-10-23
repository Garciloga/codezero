// RV-3 · EXP-ENT-03/04/05: runs the real migration on a disposable PGlite with two companies and
// four role levels. Checks permissions, cross-tenant denial, conflicts, capacity and RLS reads.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const db=new PGlite();
const [owner,manager,ana,beto,peer,partner,outsider]=Array.from({length:7},()=>randomUUID());const org=randomUUID(),other=randomUUID();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role,anon,authenticated;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create schema codezero_private;grant usage on schema codezero_private to authenticated;
create table public.profiles(id uuid primary key,status text);create table public.organizations(id uuid primary key,name text default 'Empresa');
create table public.organization_memberships(organization_id uuid references organizations(id),user_id uuid,display_name text,role text,active boolean default true,job_title text,member_kind text default 'employee',primary key(organization_id,user_id));
create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean);grant select on codezero_private.organization_access to authenticated;grant select on public.organization_memberships to authenticated;
create table public.organization_audit_log(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb,created_at timestamptz default now());
create table public.learning_activity_catalog(id bigint primary key,title text,active boolean,competencies text[]);insert into learning_activity_catalog values(1,'Unidad',true,'{x}');
create table public.notices(user_id uuid,dedupe text,title text,unique(user_id,dedupe));
create function public.notify_in_app(p_user uuid,p_dedupe text,p_category text,p_title text,p_href text) returns uuid language sql as $$insert into public.notices values(p_user,p_dedupe,p_title) on conflict do nothing returning gen_random_uuid()$$;
create table public.ops_schedules(kind text primary key,every_minutes int,offset_minutes int,priority int,enabled boolean);create table public.ops_jobs(kind text,dedupe_key text unique,payload jsonb);
create function public.ops_enqueue(p_kind text,p_dedupe text,p_payload jsonb default '{}'::jsonb,p_priority integer default 100) returns uuid language sql as $$insert into public.ops_jobs values(p_kind,p_dedupe,p_payload) on conflict do nothing returning gen_random_uuid()$$;
create table public.organizations_names(id uuid);
create table public.organization_credentials(id uuid primary key,organization_id uuid,name text,active boolean,description text default 'Descripción');
create table public.organization_credential_awards(id uuid primary key default gen_random_uuid(),credential_id uuid,organization_id uuid,user_id uuid,expires_at timestamptz,revoked_at timestamptz,superseded_at timestamptz,awarded_at timestamptz default now());`);
for(const u of [owner,manager,ana,beto,peer,partner,outsider])await db.query(`insert into profiles values($1,'active')`,[u]);
await db.query(`insert into organizations values($1),($2)`,[org,other]);
await db.query(`insert into organization_memberships(organization_id,user_id,display_name,role,job_title,member_kind) values
 ($1,$2,'Olga','owner',null,'employee'),($1,$3,'Mara','manager',null,'employee'),($1,$4,'Ana','learner','Soporte','employee'),($1,$5,'Beto','learner','Ventas','employee'),($1,$6,'Pía','learner',null,'employee'),($1,$7,'Paco','learner',null,'partner'),($8,$9,'Otro','owner',null,'employee')`,[org,owner,manager,ana,beto,peer,partner,other,outsider]);
await db.query(`insert into codezero_private.organization_access values($1,$2,$3,true),($1,$2,$4,true),($1,$5,$3,false),($1,$6,$3,true),($1,$6,$4,true),($1,$6,$2,true),($1,$6,$7,true)`,[org,manager,ana,beto,peer,owner,partner]);
const cred=randomUUID(),foreignCred=randomUUID();
await db.query(`insert into organization_credentials values($1,$2,'Incidentes N1',true),($3,$4,'Ajena',true)`,[cred,org,foreignCred,other]);
for(const f of ['20261026090000_rv3_talent_core.sql','20261026100000_rv3_passport_connect.sql'])await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
const q=async(sql,args)=>(await db.query(sql,args)).rows[0];
const later=h=>new Date(Date.now()+h*3600000).toISOString();

// Compliance
await assert.rejects(()=>q(`select define_compliance_requirement($1,$2,'Seguridad','NOM-035',$3,'{learner}',null,0)`,[org,manager,cred]),/FORBIDDEN/);
await assert.rejects(()=>q(`select define_compliance_requirement($1,$2,'Seguridad',null,$3,'{}',null,0)`,[org,owner,foreignCred]),/INVALID_CREDENTIAL/);
await assert.rejects(()=>q(`select define_compliance_requirement($1,$2,'Seguridad',null,$3,'{}',null,0)`,[other,outsider,cred]),/INVALID_CREDENTIAL/);
await assert.rejects(()=>q(`select define_compliance_requirement($1,$2,'Mal rol',null,$3,'{ceo}',null,0)`,[org,owner,cred]));
const req=(await q(`select define_compliance_requirement($1,$2,'Seguridad','NOM-035',$3,'{learner}',null,0) id`,[org,owner,cred])).id;
await db.query(`update compliance_requirements set created_at=now()-interval '1 day' where id=$1`,[req]);
await db.query(`insert into organization_credential_awards(credential_id,organization_id,user_id,expires_at) values($1,$2,$3,now()+interval '1 year')`,[cred,org,ana]);
assert.equal((await q(`select compliance_overdue_reminders() n`)).n,2);assert.equal((await q(`select compliance_overdue_reminders() n`)).n,0);
assert.deepEqual((await db.query(`select user_id from notices where dedupe like 'compliance:%' order by user_id`)).rows.map(r=>r.user_id).sort(),[beto,peer].sort());
console.log('PASS compliance: owner/admin only, same-company credential, partners and compliant people excluded, monthly idempotent reminder');

// Scheduler
await assert.rejects(()=>q(`select schedule_training_session($1,$2,'Curso',null,null,$3,$4,null,2)`,[org,ana,later(24),later(26)]),/FORBIDDEN/);
await assert.rejects(()=>q(`select schedule_training_session($1,$2,'Curso',null,null,$3,$4,null,2)`,[org,manager,later(-2),later(-1)]),/PAST_DATE/);
await assert.rejects(()=>q(`select schedule_training_session($1,$2,'Curso',null,$3,$4,$5,null,2)`,[org,manager,outsider,later(24),later(26)]));
const s1=(await q(`select schedule_training_session($1,$2,'Servicio',1,null,$3,$4,'Sala 1',1) id`,[org,manager,later(24),later(26)])).id;
const s2=(await q(`select schedule_training_session($1,$2,'Choque',null,null,$3,$4,null,5) id`,[org,manager,later(25),later(27)])).id;
await assert.rejects(()=>q(`select enroll_training_session($1,$2,$3,$4)`,[org,peer,s1,ana]),/FORBIDDEN/);
await assert.rejects(()=>q(`select enroll_training_session($1,$2,$3,$4)`,[other,outsider,s1,ana]),/NOT_FOUND|FORBIDDEN/);
await q(`select enroll_training_session($1,$2,$3,$4)`,[org,manager,s1,ana]);
await assert.rejects(()=>q(`select enroll_training_session($1,$2,$3,$4)`,[org,manager,s1,beto]),/FULL/);
await assert.rejects(()=>q(`select enroll_training_session($1,$2,$3,$4)`,[org,manager,s2,ana]),/SCHEDULE_CONFLICT/);
await q(`select declare_training_unavailability($1,$2,$3,$4,'Vacaciones',null)`,[org,beto,later(24.5),later(48)]);
await assert.rejects(()=>q(`select enroll_training_session($1,$2,$3,$4)`,[org,manager,s2,beto]),/SCHEDULE_CONFLICT/);
await assert.rejects(()=>q(`select set_training_enrollment_status($1,$2,$3,$4,'attended')`,[org,manager,s1,ana]),/NOT_CURRENT/);
await q(`select set_training_enrollment_status($1,$2,$3,$4,'withdrawn')`,[org,ana,s1,ana]);
await q(`select enroll_training_session($1,$2,$3,$4)`,[org,manager,s1,ana]);
await q(`select reschedule_training_session($1,$2,$3,$4,$5,false)`,[org,manager,s1,later(48),later(49)]);
await assert.rejects(()=>q(`select reschedule_training_session($1,$2,$3,null,null,true)`,[org,peer,s1]),/FORBIDDEN/);
await db.query(`update training_sessions set starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour' where id=$1`,[s1]);
await assert.rejects(()=>q(`select set_training_enrollment_status($1,$2,$3,$4,'attended')`,[org,ana,s1,ana]),/SELF_REVIEW/);
await q(`select set_training_enrollment_status($1,$2,$3,$4,'attended')`,[org,manager,s1,ana]);
assert.ok((await q(`select count(*)::int n from notices where dedupe like 'training:%'`)).n>=2);
console.log('PASS scheduler: managers only, capacity, overlap and declared unavailability conflicts, withdraw before start, attendance by another person');

// Internal projects
await assert.rejects(()=>q(`select create_internal_project($1,$2,'Piloto','Proyecto interno de mejora de soporte nivel 1','{}',1,4)`,[org,ana]),/FORBIDDEN/);
const p=(await q(`select create_internal_project($1,$2,'Piloto','Proyecto interno de mejora de soporte nivel 1','{soporte}',1,4) id`,[org,manager])).id;
await assert.rejects(()=>q(`select apply_internal_project($1,$2,$3,'Quiero aprender soporte de nivel uno')`,[org,partner,p]),/FORBIDDEN/);
await assert.rejects(()=>q(`select apply_internal_project($1,$2,$3,'Quiero aprender soporte de nivel uno')`,[other,outsider,p]),/NOT_FOUND/);
await assert.rejects(()=>q(`select apply_internal_project($1,$2,$3,'Quiero aprender soporte de nivel uno')`,[org,manager,p]),/SELF_REVIEW/);
await q(`select apply_internal_project($1,$2,$3,'Quiero aprender soporte de nivel uno')`,[org,ana,p]);
await q(`select apply_internal_project($1,$2,$3,'Me interesa mejorar mis habilidades')`,[org,beto,p]);
await assert.rejects(()=>q(`select apply_internal_project($1,$2,$3,'Quiero aprender soporte de nivel uno')`,[org,ana,p]),/ALREADY_ENROLLED/);
await assert.rejects(()=>q(`select update_internal_participation($1,$2,$3,$4,'accept',null,null)`,[org,ana,p,ana]),/SELF_REVIEW/);
await assert.rejects(()=>q(`select update_internal_participation($1,$2,$3,$4,'accept',null,null)`,[org,peer,p,ana]),/FORBIDDEN/);
await q(`select update_internal_participation($1,$2,$3,$4,'accept',null,null)`,[org,manager,p,ana]);
await assert.rejects(()=>q(`select update_internal_participation($1,$2,$3,$4,'accept',null,null)`,[org,manager,p,beto]),/FULL/);
await assert.rejects(()=>q(`select update_internal_participation($1,$2,$3,$4,'evaluate','Buen trabajo en el piloto','meets')`,[org,manager,p,ana]),/EVIDENCE_REQUIRED/);
await q(`select update_internal_participation($1,$2,$3,$4,'evidence','Documenté veinte casos resueltos y la guía',null)`,[org,ana,p,ana]);
await assert.rejects(()=>q(`select update_internal_participation($1,$2,$3,$4,'evaluate','Me evalúo a mí misma','meets')`,[org,ana,p,ana]),/SELF_REVIEW/);
await q(`select update_internal_participation($1,$2,$3,$4,'evaluate','Buen trabajo en el piloto','meets')`,[org,manager,p,ana]);
assert.equal((await q(`select status from internal_project_participants where user_id=$1`,[ana])).status,'completed');
console.log('PASS projects: voluntary self-application by employees, no self-decision/evaluation, slots, evaluation requires evidence');

// RLS reads as authenticated
const as=async uid=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.uid','${uid}',false);`);
await as(outsider);
for(const t of ['compliance_requirements','training_sessions','training_session_enrollments','training_unavailability','internal_projects','internal_project_participants'])assert.equal((await q(`select count(*)::int n from ${t}`)).n,0,t);
await assert.rejects(()=>db.query(`insert into internal_projects(organization_id,title,summary,slots,hours_per_week,owner_id) values($1,'x','yyyyyyyyyyyyyyyyyyyyyyyy',1,1,$2)`,[org,outsider]));
await assert.rejects(()=>db.query(`select create_internal_project($1,$2,'Piloto','Proyecto interno de mejora de soporte nivel 1','{}',1,4)`,[org,owner]));
await as(peer);
assert.equal((await q(`select count(*)::int n from training_session_enrollments`)).n,1);assert.equal((await q(`select count(*)::int n from training_unavailability`)).n,0);
await as(beto);
assert.equal((await q(`select count(*)::int n from internal_project_participants`)).n,1);assert.equal((await q(`select count(*)::int n from training_unavailability`)).n,1);
console.log('PASS RLS: other company reads nothing, no direct writes or RPC for authenticated, viewers see only accessible people');

// Skill Passport, Connect and calendar (second migration), back as superuser.
await db.exec('reset role');
const h=c=>c.repeat(64);
const anaAward=(await q(`select id from organization_credential_awards where user_id=$1`,[ana])).id;
await assert.rejects(()=>q(`select create_skill_passport($1,$2,$3,'Mi pasaporte',$4,'{}',30)`,[org,beto,h('a'),[anaAward]]),/INVALID_CREDENTIAL/);
await assert.rejects(()=>q(`select create_skill_passport($1,$2,$3,'Mi pasaporte',$4,'{}',30)`,[other,outsider,h('a'),[anaAward]]),/INVALID_CREDENTIAL/);
await assert.rejects(()=>q(`select create_skill_passport($1,$2,$3,'Mi pasaporte','{}',$4,30)`,[org,beto,h('a'),[p]]),/NOT_FOUND/);
const pass=(await q(`select create_skill_passport($1,$2,$3,'Mi pasaporte',$4,$5,30) id`,[org,ana,h('a'),[anaAward],[p]])).id;
let view=(await q(`select read_skill_passport($1) v`,[h('a')])).v;
assert.equal(view.holder,'Ana');assert.equal(view.credentials[0].status,'valid');assert.equal(view.projects[0].title,'Piloto');assert.ok(!JSON.stringify(view).includes('Buen trabajo'));
await db.query(`update organization_credential_awards set revoked_at=now() where id=$1`,[anaAward]);
assert.equal((await q(`select read_skill_passport($1) v`,[h('a')])).v.credentials[0].status,'revoked');
await assert.rejects(()=>q(`select revoke_skill_passport($1,$2,$3)`,[org,beto,pass]),/NOT_FOUND/);
await q(`select revoke_skill_passport($1,$2,$3)`,[org,ana,pass]);
assert.equal((await q(`select read_skill_passport($1) v`,[h('a')])).v,null);assert.equal((await q(`select read_skill_passport('nope') v`)).v,null);
console.log('PASS passport: holder-only selection, live status (revocation shows), no evaluation notes, revocable, cross-tenant denied');

await assert.rejects(()=>q(`select define_connector($1,$2,'slack','Canal','https://hooks.slack.com/services/T0/B0/x','{training.scheduled}')`,[org,manager]),/FORBIDDEN/);
await assert.rejects(()=>q(`select define_connector($1,$2,'slack','Canal','https://evil.example.com/services/T0','{training.scheduled}')`,[org,owner]),/INVALID_INPUT/);
await assert.rejects(()=>q(`select define_connector($1,$2,'teams','Canal','https://hooks.slack.com/services/T0/B0/x','{training.scheduled}')`,[org,owner]),/INVALID_INPUT/);
const conn=(await q(`select define_connector($1,$2,'slack','Canal','https://hooks.slack.com/services/T0/B0/xyz','{training.scheduled,project.published}') id`,[org,owner])).id;
await q(`select define_connector($1,$2,'teams','Equipo','https://prod-01.westus.logic.azure.com:443/workflows/abc/triggers/manual/paths/invoke?sig=1','{compliance.digest}')`,[org,owner]);
await q(`select schedule_training_session($1,$2,'Otra',null,null,$3,$4,null,5)`,[org,manager,later(72),later(73)]);
await q(`select create_internal_project($1,$2,'Segundo','Proyecto interno con difusión en canal corporativo','{}',2,2)`,[org,manager]);
await q(`select schedule_training_session($1,$2,'Ajena',null,null,$3,$4,null,5)`,[other,outsider,later(72),later(73)]);
const jobs=(await db.query(`select payload from ops_jobs where kind='connect.deliver'`)).rows.map(r=>r.payload);
assert.equal(jobs.length,2);assert.ok(jobs.every(j=>j.connector===conn));assert.ok(!JSON.stringify(jobs).match(/Ana|Beto|Mara/));
assert.ok((await q(`select compliance_connect_digest() n`)).n>=1);
assert.equal(await q(`select record_connector_delivery($1,'training.scheduled','sent',200,null) ok`,[conn]).then(r=>r.ok),true);
await assert.rejects(()=>q(`select revoke_connector($1,$2,$3)`,[org,manager,conn]),/FORBIDDEN/);
await q(`select revoke_connector($1,$2,$3)`,[org,owner,conn]);
assert.equal(await q(`select record_connector_delivery($1,'training.scheduled','skipped',null,'REVOKED') ok`,[conn]).then(r=>r.ok),false);
console.log('PASS connect: owner/admin consent, provider host allowlist, per-event fan-out without names, other company isolated, revocation stops delivery');

await q(`select rotate_calendar_feed($1,$2,$3)`,[org,ana,h('c')]);
await db.query(`update training_sessions set starts_at=now()+interval '5 days',ends_at=now()+interval '5 days 1 hour' where id=$1`,[s1]);
assert.deepEqual((await db.query(`select title from calendar_feed_sessions($1)`,[h('c')])).rows.map(r=>r.title),['Servicio']);
await q(`select rotate_calendar_feed($1,$2,null)`,[org,ana]);assert.equal((await db.query(`select * from calendar_feed_sessions($1)`,[h('c')])).rows.length,0);
await as(owner);
assert.equal((await q(`select count(*)::int n from organization_connectors`)).n,2);
await assert.rejects(()=>db.query(`select webhook_url from organization_connectors`));
await assert.rejects(()=>db.query(`select token_hash from skill_passports`));
await as(ana);assert.equal((await q(`select count(*)::int n from organization_connectors`)).n,0);assert.equal((await q(`select count(*)::int n from skill_passports`)).n,1);
console.log('PASS calendar feed rotate/revoke; webhook URL and passport hash never readable by clients; learners see no connectors');
