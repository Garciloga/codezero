// Cierre de Business Expansion · alertas del sistema y enlace de hitos 30/60/90, en PGlite (sin red).
// Uso: node scripts/business-ops-closure-db-check.mjs
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID as id} from 'node:crypto';
const db=new PGlite();
const [A,B,C,D]=[id(),id(),id(),id()];const [owner,lead,ana,beto,blead,clead,dlead,lead2]=Array.from({length:8},id);
const file=p=>fs.readFileSync(new URL('../supabase/'+p,import.meta.url),'utf8');
// Los permisos por defecto de Supabase dan EXECUTE a la API en toda función nueva: se reproducen para detectar revokes faltantes.
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role,anon,authenticated;
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated,service_role;grant execute on function auth.uid() to authenticated,service_role;
create schema codezero_private;create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean);grant usage on schema codezero_private to service_role;grant all on all tables in schema codezero_private to service_role;
create table public.profiles(id uuid primary key,full_name text,status text,deleted_at timestamptz);
create table public.organizations(id uuid primary key,name text,active boolean default true);
create table public.organization_memberships(organization_id uuid,user_id uuid,display_name text,role text,active boolean default true,learning_position_key text,primary key(organization_id,user_id));
create table public.organization_audit_log(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb,created_at timestamptz default now());
create table public.courses(id bigint primary key,slug text,status text);create table public.levels(id bigint primary key,course_id bigint,level_number int,title text,status text);
create table public.issued_block_diplomas(id uuid primary key default gen_random_uuid(),user_id uuid,level_id bigint,level_number int,learner_name text,block_title text,requirements jsonb,issued_at timestamptz default now());grant all on all tables in schema public to service_role;`);
const q=(s,a=[])=>db.query(s,a),all=async(s,a)=>(await q(s,a)).rows,one=async(s,a)=>(await all(s,a))[0],pass=m=>console.log('PASS '+m);
const as=async u=>{await db.exec('reset role');await q(`select set_config('request.jwt.uid',$1,false)`,[u??'']);await db.exec(u?'set role authenticated':'set role service_role');};
const root=async()=>{await db.exec('reset role');await q(`select set_config('request.jwt.uid','',false)`);};
for(const [o,n] of [[A,'A'],[B,'B'],[C,'C'],[D,'D']])await q('insert into organizations values($1,$2,true)',[o,n]);
for(const [o,u,n,r] of [[A,owner,'Olga','owner'],[A,lead,'Lía','manager'],[A,lead2,'Leo','manager'],[A,ana,'Ana','learner'],[A,beto,'Beto','learner'],[B,blead,'Bea','manager'],[C,clead,'Cira','manager'],[D,dlead,'Dana','manager']]){
 await q(`insert into profiles values($1,$2,'active',null)`,[u,n]);await q('insert into organization_memberships values($1,$2,$3,$4,true)',[o,u,n,r]);}
await q('insert into codezero_private.organization_access values($1,$2,$4,true),($1,$3,$4,false)',[A,owner,lead,ana]); // lead2 no tiene acceso a Ana
const NEW=['20261226090000_business_ops_system_alerts','20261226091000_business_ops_onboarding_milestones'];
for(const f of ['20261023090000_academic_activity_attempts','20261023120000_people_development','20261023160000_onboarding_managers_confirm','20261104100001_business_ops_foundation','20261104100200_business_ops_rpc_privileges','20261104100400_business_module_entitlements'])await db.exec(file(`migrations/${f}.sql`));
const def=async()=>all(`select p.oid::regprocedure::text f,md5(p.prosrc) h from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'business_ops_%' order by 1`);
const before=await def();
for(const f of NEW)await db.exec(file(`migrations/${f}.sql`));
await db.exec(`insert into business_module_entitlements(organization_id,operations_enabled,approved_at,approved_by) select o,o<>'${C}',now(),'${owner}' from unnest(array['${A}','${B}','${C}','${D}']::uuid[]) o`);

// ── Alertas del sistema
const seed=async(o,u,creator=u)=>(await one(`insert into business_ops_tasks(organization_id,title,assignee_id,created_by,due_at) values($1,'Vencida',$2,$3,now()-interval '2 days') returning id`,[o,u,creator])).id;
const tA=await seed(A,ana,lead),tSame=await seed(A,beto,beto),tB=await seed(B,blead),tC=await seed(C,clead),tD=await seed(D,dlead);
await q(`insert into business_ops_handoffs(organization_id,title,from_user,to_user,status,due_at) values($1,'Entrega',$2,$3,'draft',now()-interval '1 day')`,[A,lead,ana]);
await q(`update business_ops_handoffs set status='sent'`);
const art=(await one(`insert into business_ops_articles(organization_id,title,owner_id) values($1,'Manual',$2) returning id`,[A,lead])).id;
await q(`update business_ops_articles set status='in_review' where id=$1`,[art]);await q(`update business_ops_articles set status='published' where id=$1`,[art]);await q(`update business_ops_articles set review_due_at=current_date-1 where id=$1`,[art]);
const obs=[];for(const st of ['cancelled','active']){const o=(await one(`insert into business_ops_onboardings(organization_id,employee_id,start_date) values($1,$2,current_date-40) returning id`,[A,beto])).id;await q(`insert into business_ops_onboarding_tasks(organization_id,onboarding_id,title,phase,area,owner_id,due_at) values($1,$2,'Paso','d30','manager',$3,now()-interval '1 day')`,[A,o,lead]);if(st!=='active')await q(`update business_ops_onboardings set status=$2 where id=$1`,[o,st]);obs.push(o);}
const wf=(await one(`insert into business_ops_workflows(organization_id,name,owner_id) values($1,'Cancelado',$2) returning id`,[A,lead])).id;
const tCancelled=(await one(`insert into business_ops_tasks(organization_id,workflow_id,title,assignee_id,created_by,due_at) values($1,$2,'De proceso cancelado',$3,$3,now()-interval '2 days') returning id`,[A,wf,ana])).id;
await q(`update business_ops_workflows set status='cancelled' where id=$1`,[wf]);
await db.exec(`delete from business_ops_notifications;
create function fail_b() returns trigger language plpgsql as $$begin if new.organization_id='${B}' then raise exception 'falla simulada'; end if;return new;end$$;create trigger zz before insert on business_ops_notifications for each row execute function fail_b();`);
for(const u of [lead,owner,ana]){await as(u);await assert.rejects(q('select * from business_ops_scan_alerts_system()'),/permission denied/);await assert.rejects(q('select * from business_ops_scan_alerts_core($1)',[A]),/permission denied/);await assert.rejects(q(`select business_ops_alert_notify($1,$2,'a.bcd','x',$1,'x')`,[A,ana]),/permission denied/);}
await db.exec('reset role;set role anon');await assert.rejects(q('select * from business_ops_scan_alerts_system()'),/permission denied/);await assert.rejects(q('select business_ops_scan_alerts($1)',[A]),/permission denied/);
await as(ana);await assert.rejects(q('select business_ops_scan_alerts($1)',[A]),/FORBIDDEN/);await as(lead);await assert.rejects(q('select business_ops_scan_alerts($1)',[B]),/FORBIDDEN/);
pass('sólo service_role ejecuta el escaneo del sistema; el botón sigue exigiendo líder de esa empresa');
await as(null);const run=Object.fromEntries((await all('select * from business_ops_scan_alerts_system()')).map(r=>[r.organization_id,r]));
assert.deepEqual(Object.keys(run).sort(),[A,B,D].sort());assert.equal(run[B].error_code,'P0001');assert.equal(run[D].error_code,null);assert.equal(run[D].notices,1);
await root();assert.equal((await one('select escalation_level l from business_ops_tasks where id=$1',[tB])).l,0);assert.equal((await one('select escalation_level l from business_ops_tasks where id=$1',[tC])).l,0);
pass('una empresa que falla se revierte sola y las demás continúan; sin Operaciones habilitado no se recorre');
assert.equal(run[A].error_code,null);assert.equal(run[A].notices,7,'ana+lead tarea, beto propia, 2 transferencia, 1 onboarding, 1 artículo');
assert.equal((await all('select 1 from business_ops_notifications where resource_id=$1',[tSame])).length,1);assert.equal((await all('select 1 from business_ops_notifications where resource_id=$1',[tCancelled])).length,0);
pass('un aviso por persona y elemento; sin avisos de procesos o incorporaciones cancelados');
await as(null);assert.equal((await all('select * from business_ops_scan_alerts_system()')).find(r=>r.organization_id===A).notices,0);
await as(lead);await q('select business_ops_scan_alerts($1)',[A]);await root();
assert.equal((await one('select max(n)::int m from (select count(*) n from business_ops_notifications group by recipient_id,resource_id,dedupe_day) x')).m,1);
assert.equal((await one('select escalation_level l from business_ops_tasks where id=$1',[tA])).l,1);
pass('repetir el cron o pulsar el botón el mismo día no duplica avisos ni vuelve a escalar');
await db.exec(`update business_ops_notifications set dedupe_day=dedupe_day-1;update business_ops_tasks set escalated_at=now()-interval '1 day'+interval '5 minutes' where escalated_at is not null`);
if((await one(`select (now()-interval '1 day'+interval '5 minutes')::date<current_date ok`)).ok){await as(null);assert.equal((await all('select * from business_ops_scan_alerts_system()')).find(r=>r.organization_id===A).notices,7);await root();assert.equal((await one('select escalation_level l from business_ops_tasks where id=$1',[tA])).l,2);pass('al día siguiente vuelve a avisar aunque el cron corra unos minutos antes');}
await q('update organization_memberships set active=false where user_id=$1',[ana]);await db.exec('delete from business_ops_notifications;update business_ops_tasks set escalated_at=null');
await as(null);await q('select * from business_ops_scan_alerts_system()');await root();assert.equal((await all('select 1 from business_ops_notifications where recipient_id=$1',[ana])).length,0);await q('update organization_memberships set active=true where user_id=$1',[ana]);
pass('no avisa a personas dadas de baja');

// ── Hitos 30/60/90
await db.exec('delete from business_ops_onboarding_tasks;delete from business_ops_onboardings');
await as(lead);
const tpl=(await one(`insert into business_ops_onboarding_templates(organization_id,name,tasks) values($1,'Alta','[{"title":"Accesos","phase":"d30","area":"it","milestone_key":"d30-tools-ready"},{"title":"Uno a uno","phase":"d30","area":"employee","milestone_key":"d30-first-one-on-one"},{"title":"Entregable","phase":"d90","area":"manager","requires_evidence":true,"milestone_key":"d90-reviewed-deliverable"},{"title":"Normal","phase":"d60","area":"manager"}]') returning id`,[A])).id;
await as(null);const people=(actor,key,on=true)=>one('select set_onboarding_milestone_v2($1,$2,$3,$4,$5) ok',[A,actor,ana,key,on]);
await people(owner,'d30-tools-ready');
await as(lead);const ob=(await one('select business_ops_start_onboarding($1,$2,$3,current_date,$4,$5,$5) id',[A,ana,tpl,owner,lead])).id;
const T=async k=>{await root();return one('select * from business_ops_onboarding_tasks where onboarding_id=$1 and milestone_key=$2',[ob,k]);};
const M=async k=>{await root();return (await all('select * from onboarding_milestone_confirmations where user_id=$1 and milestone_key=$2 and revoked_at is null',[ana,k]));};
const tools=await T('d30-tools-ready');assert.ok(tools.done_at);assert.equal(tools.done_by,owner);
pass('un hito confirmado antes de iniciar la incorporación aparece hecho, a nombre de quien lo confirmó');
const o1=await T('d30-first-one-on-one');const tick=(t,on)=>q(`update business_ops_onboarding_tasks set done_at=${on?'now()':'null'} where id=$1`,[t.id]);
await as(ana);await tick(o1,true);assert.equal((await M('d30-first-one-on-one')).length,0);
await as(ana);const st=(await all('select * from business_ops_onboarding_milestones($1)',[ob])).find(r=>r.milestone_key==='d30-first-one-on-one');assert.equal(st.confirmed,false);assert.equal(st.can_confirm,false);
pass('la persona completa su tarea pero nunca confirma su propio hito');
await as(null);await people(lead,'d30-first-one-on-one');assert.equal((await T('d30-first-one-on-one')).done_by,ana);await as(null);await people(lead,'d30-first-one-on-one',false);assert.ok((await T('d30-first-one-on-one')).done_at);
pass('confirmar o retirar en Personas no borra lo que completó otra persona');
await as(lead);await tick(o1,false);await as(lead);await tick(o1,true);const m1=await M('d30-first-one-on-one');assert.equal(m1.length,1);assert.equal(m1[0].confirmed_by,lead);
assert.equal((await one(`select count(*)::int n from organization_audit_log where metadata->>'source'='business_ops' and action='onboarding_milestone_confirmed'`)).n,1);
await as(ana);await assert.rejects(tick(o1,false),/FORBIDDEN/);await as(lead2);await assert.rejects(tick(o1,false),/FORBIDDEN/);
await as(lead);await tick(o1,false);assert.equal((await M('d30-first-one-on-one')).length,0);
pass('completar en Operaciones confirma en Personas sólo si puede confirmar; desmarcar lo retira; otros no pueden retirarlo');
await as(lead2);await tick(o1,true);assert.equal((await M('d30-first-one-on-one')).length,0);
await as(lead2);assert.equal((await all('select * from business_ops_onboarding_milestones($1)',[ob])).length,0);await as(blead);assert.equal((await all('select * from business_ops_onboarding_milestones($1)',[ob])).length,0);
pass('un líder sin acceso a la persona completa la tarea pero no confirma ni ve el hito; otra empresa no ve nada');
const del=await T('d90-reviewed-deliverable');await as(null);await people(lead,'d90-reviewed-deliverable');assert.equal((await T('d90-reviewed-deliverable')).done_at,null);
pass('con evidencia obligatoria, el hito confirmado no salta el requisito');
await as(null);await people(owner,'d30-tools-ready',false);assert.equal((await T('d30-tools-ready')).done_at,null);await as(null);await people(owner,'d30-tools-ready');const again=await T('d30-tools-ready');assert.ok(again.done_at);assert.equal(again.done_by,owner);
pass('retirar y volver a confirmar en Personas se refleja en Operaciones');
await as(ana);await assert.rejects(q(`update business_ops_onboarding_tasks set milestone_key=null where id=$1`,[o1.id]),/FORBIDDEN/);
await as(lead);await assert.rejects(q(`update business_ops_onboarding_tasks set milestone_key='d30-tools-ready' where id=$1`,[o1.id]),/duplicate key/);await assert.rejects(q(`update business_ops_onboarding_tasks set milestone_key='d60-feedback' where id=$1`,[o1.id]),/check constraint/);
const free=(await one(`select id from business_ops_onboarding_tasks where onboarding_id=$1 and milestone_key is null`,[ob])).id;await as(null);await people(lead,'d60-feedback');await as(lead2);await q(`update business_ops_onboarding_tasks set milestone_key='d60-feedback' where id=$1`,[free]);assert.equal((await T('d60-feedback')).done_by,lead);
pass('sólo líderes enlazan, un hito por incorporación y fase coherente; enlazar una tarea existente refleja lo confirmado');

// ── Reversa
await root();const counts=async()=>one(`select (select count(*)::int from business_ops_onboarding_tasks) t,(select count(*)::int from onboarding_milestone_confirmations) m,(select count(*)::int from business_ops_notifications) n`);
const c0=await counts();for(const f of [...NEW].reverse())await db.exec(file(`rollbacks/${f}.down.sql`));
assert.deepEqual(await counts(),c0);assert.deepEqual(await def(),before);
await as(null);await people(lead,'d30-tools-ready',false);await root();for(const f of NEW)await db.exec(file(`migrations/${f}.sql`));
pass('la reversa restaura las funciones originales sin borrar registros y la migración puede volver a aplicarse');
console.log('ALL BUSINESS OPS CLOSURE CHECKS PASSED');
