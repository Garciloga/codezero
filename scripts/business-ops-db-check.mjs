// Garciloga Business Operations · verificación de BD en PGlite (sin red, sin producción).
// Cubre: RLS, aislamiento multiempresa, roles, máquinas de estado, auditoría, eventos y notificaciones.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID as id} from 'node:crypto';
const db=new PGlite();
const [org,other]=[id(),id()];const [owner,lead,ana,beto,outsider]=[id(),id(),id(),id(),id()];
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role,anon,authenticated;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create table public.organizations(id uuid primary key,name text,active boolean default true);
create table public.organization_memberships(organization_id uuid,user_id uuid,display_name text,role text,active boolean default true,learning_position_key text,primary key(organization_id,user_id));`);
await db.query(`insert into organizations values($1,'Acme',true),($2,'Other',true)`,[org,other]);
await db.query(`insert into organization_memberships(organization_id,user_id,display_name,role,active) values($1,$2,'Olga','owner',true),($1,$3,'Lía','manager',true),($1,$4,'Ana','learner',true),($1,$5,'Beto','learner',true),($6,$7,'Otto','owner',true)`,[org,owner,lead,ana,beto,other,outsider]);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261104100001_business_ops_foundation.sql',import.meta.url),'utf8'));
await db.exec('set role authenticated');
const as=async u=>db.query(`select set_config('request.jwt.uid',$1,false)`,[u]);
const one=async(sql,a=[])=>(await db.query(sql,a)).rows[0];
const all=async(sql,a=[])=>(await db.query(sql,a)).rows;
const rejects=(p,re)=>assert.rejects(p,re);
const pass=m=>console.log('PASS '+m);

// ── Handoff: creación → envío → incompleta → reenvío → aceptación → checklist → cierre
await as(ana);
const h=(await one(`insert into business_ops_handoffs(organization_id,title,from_user,to_user,from_department,to_department,history_summary,due_at) values($1,'Cliente Delta',$2,$3,'Ventas','Soporte','Historial',now()+interval '2 days') returning id`,[org,ana,beto])).id;
await one(`insert into business_ops_handoff_items(organization_id,handoff_id,kind,label) values($1,$2,'checklist','Accesos CRM') returning id`,[org,h]);
const commit=(await one(`insert into business_ops_handoff_items(organization_id,handoff_id,kind,label) values($1,$2,'commitment','Llamada de seguimiento') returning id`,[org,h])).id;
await rejects(db.query(`insert into business_ops_handoffs(organization_id,title,from_user,to_user) values($1,'Spoof',$2,$3)`,[org,beto,ana]),/row-level security/);
await rejects(db.query(`insert into business_ops_handoffs(organization_id,title,from_user,to_user) values($1,'Ajeno',$2,$3)`,[org,ana,outsider]),/NOT_A_MEMBER/);
pass('handoff draft: sólo el saliente (o líder) crea; receptor debe ser miembro');
await rejects(db.query(`update business_ops_handoffs set status='accepted' where id=$1`,[h]),/INVALID_TRANSITION/);
await db.query(`update business_ops_handoffs set status='sent' where id=$1`,[h]);
await rejects(db.query(`update business_ops_handoffs set status='accepted' where id=$1`,[h]),/FORBIDDEN/);
await as(beto);
assert.equal((await all(`select * from business_ops_notifications where kind='handoff.received'`)).length,1);
await rejects(db.query(`update business_ops_handoffs set status='incomplete' where id=$1`,[h]),/REASON_REQUIRED/);
await db.query(`update business_ops_handoffs set status='incomplete',response_note='Falta contrato' where id=$1`,[h]);
await rejects(db.query(`insert into business_ops_handoff_items(organization_id,handoff_id,kind,label) values($1,$2,'checklist','x')`,[org,h]),/FORBIDDEN/);
await as(ana);
await db.query(`insert into business_ops_handoff_items(organization_id,handoff_id,kind,label) values($1,$2,'history','Contrato firmado 2026')`,[org,h]);
await db.query(`update business_ops_handoffs set status='sent' where id=$1`,[h]);
await rejects(db.query(`insert into business_ops_handoff_items(organization_id,handoff_id,kind,label) values($1,$2,'checklist','tarde')`,[org,h]),/LOCKED/);
await as(beto);
await db.query(`update business_ops_handoffs set status='accepted' where id=$1`,[h]);
await rejects(db.query(`update business_ops_handoffs set status='closed' where id=$1`,[h]),/CHECKLIST_PENDING/);
await db.query(`update business_ops_handoff_items set done=true where handoff_id=$1`,[h]);
assert.equal((await one(`select done_by from business_ops_handoff_items where id=$1`,[commit])).done_by,beto);
await db.query(`update business_ops_handoffs set status='closed' where id=$1`,[h]);
await rejects(db.query(`update business_ops_handoffs set title='Cambio' where id=$1`,[h]),/LOCKED/);
pass('handoff completo: envío, incompleta con motivo, reenvío, aceptación, checklist obligatorio y cierre bloqueado');

// ── Aislamiento multiempresa
await as(outsider);
assert.equal((await all(`select * from business_ops_handoffs`)).length,0);
assert.equal((await all(`select * from business_ops_handoff_items`)).length,0);
await rejects(db.query(`insert into business_ops_handoffs(organization_id,title,from_user,to_user) values($1,'x',$2,$3)`,[org,outsider,ana]),/row-level security|NOT_A_MEMBER/);
await rejects(db.query(`insert into business_ops_workflow_templates(organization_id,name,steps) values($1,'Robo','[{"title":"x"}]')`,[org]),/row-level security/);
const upd=await db.query(`update business_ops_handoffs set title='hack' where id=$1`,[h]);assert.equal(upd.affectedRows??0,0);
pass('aislamiento: otra organización no lee, no inserta ni actualiza');

// ── Auditoría y eventos
await as(lead);
const audit=await all(`select action,from_status,to_status from business_ops_audit where resource_id=$1 order by id`,[h]);
assert.ok(audit.some(r=>r.to_status==='closed'));
await as(ana);assert.equal((await all(`select * from business_ops_audit`)).length,0);
await as(owner);assert.equal((await all(`select * from business_ops_events where event_type='handoff.completed'`)).length,1);
await as(lead);assert.equal((await all(`select * from business_ops_events`)).length,0);
pass('auditoría visible a líderes; outbox de eventos (contrato V1) sólo admins');

// ── Operations: plantilla → proceso → dependencias → aprobación → cierre automático
await as(lead);
const tpl=(await one(`insert into business_ops_workflow_templates(organization_id,name,steps) values($1,'Alta de proveedor','[{"title":"Recibir documentos","offset_days":0},{"title":"Validar fiscal","depends_on":[0],"requires_approval":true,"priority":"high"},{"title":"Dar de alta en ERP","depends_on":[1]}]') returning id`,[org])).id;
await as(ana);await rejects(db.query(`select business_ops_start_workflow($1,$2,'X',$3)`,[org,tpl,ana]),/FORBIDDEN/);
await as(lead);
const wf=(await one(`select business_ops_start_workflow($1,$2,'Proveedor Norte',$3) id`,[org,tpl,lead])).id;
const tasks=await all(`select id,title,depends_on from business_ops_tasks where workflow_id=$1 order by created_at,title`,[wf]);
assert.equal(tasks.length,3);
const t0=tasks.find(t=>t.title==='Recibir documentos').id,t1=tasks.find(t=>t.title==='Validar fiscal').id,t2=tasks.find(t=>t.title==='Dar de alta en ERP').id;
assert.deepEqual((await one(`select depends_on from business_ops_tasks where id=$1`,[t1])).depends_on,[t0]);
await db.query(`update business_ops_tasks set assignee_id=$2 where id in ($1,$3,$4)`,[t0,ana,t1,t2]);
await as(ana);
await rejects(db.query(`update business_ops_tasks set status='in_progress' where id=$1`,[t1]),/DEPENDENCY_PENDING/);
await rejects(db.query(`update business_ops_tasks set assignee_id=$2 where id=$1`,[t0,beto]),/FORBIDDEN/);
await rejects(db.query(`update business_ops_tasks set status='blocked' where id=$1`,[t0]),/REASON_REQUIRED/);
await db.query(`update business_ops_tasks set status='in_progress' where id=$1`,[t0]);
await db.query(`update business_ops_tasks set status='done' where id=$1`,[t0]);
await db.query(`update business_ops_tasks set status='in_progress' where id=$1`,[t1]);
await rejects(db.query(`update business_ops_tasks set status='done' where id=$1`,[t1]),/APPROVAL_REQUIRED/);
await db.query(`update business_ops_tasks set status='awaiting_approval' where id=$1`,[t1]);
await rejects(db.query(`update business_ops_tasks set status='done' where id=$1`,[t1]),/APPROVER_FORBIDDEN/);
await as(lead);
assert.ok((await all(`select * from business_ops_notifications where kind='task.approval_requested'`)).length>=1);
await db.query(`update business_ops_tasks set status='done' where id=$1`,[t1]);
assert.equal((await one(`select approved_by from business_ops_tasks where id=$1`,[t1])).approved_by,lead);
const sub=(await one(`insert into business_ops_tasks(organization_id,workflow_id,parent_id,title,assignee_id) values($1,$2,$3,'Subtarea ERP',$4) returning id`,[org,wf,t2,ana])).id;
await as(ana);
await db.query(`update business_ops_tasks set status='in_progress' where id=$1`,[t2]);
await rejects(db.query(`update business_ops_tasks set status='done' where id=$1`,[t2]),/SUBTASKS_PENDING/);
await db.query(`update business_ops_tasks set status='done' where id=$1`,[sub]);
await db.query(`update business_ops_tasks set status='done' where id=$1`,[t2]);
assert.equal((await one(`select status from business_ops_workflows where id=$1`,[wf])).status,'completed');
await as(lead);await rejects(db.query(`update business_ops_tasks set depends_on=array[$2]::uuid[] where id=$1`,[t0,t2]),/DEPENDENCY_CYCLE/);
await as(owner);assert.equal((await one(`select count(*)::int n from business_ops_events where event_type='operations.task.completed'`)).n,4);
pass('operations: plantilla, dependencias, bloqueo con motivo, aprobación por líder distinto, subtareas y cierre automático del proceso');

// ── Escalación
await as(lead);
const late=(await one(`insert into business_ops_tasks(organization_id,title,assignee_id,due_at) values($1,'Vencida',$2,now()-interval '2 days') returning id`,[org,beto])).id;
assert.ok((await one(`select business_ops_scan_alerts($1) n`,[org])).n>=1);
assert.equal((await one(`select escalation_level from business_ops_tasks where id=$1`,[late])).escalation_level,1);
await one(`select business_ops_scan_alerts($1) n`,[org]);
assert.equal((await one(`select escalation_level from business_ops_tasks where id=$1`,[late])).escalation_level,1);
await as(beto);assert.equal((await all(`select * from business_ops_notifications where kind='task.overdue'`)).length,1);
await rejects(db.query(`select business_ops_scan_alerts($1)`,[org]),/FORBIDDEN/);
await db.query(`update business_ops_notifications set read_at=now() where kind='task.overdue'`);
await rejects(db.query(`update business_ops_notifications set title='x'`),/permission denied/);
pass('escalación idempotente por día, notificaciones propias y sólo read_at editable');

// ── Comentarios
await as(ana);
await db.query(`insert into business_ops_comments(organization_id,resource_type,resource_id,body) values($1,'task',$2,'Listo')`,[org,t0]);
await as(outsider);
await rejects(db.query(`insert into business_ops_comments(organization_id,resource_type,resource_id,body) values($1,'task',$2,'spam')`,[org,t0]),/row-level security/);
assert.equal((await all(`select * from business_ops_comments`)).length,0);
pass('comentarios: sólo sobre recursos visibles de la organización');

// ── Knowledge
await as(ana);
const art=(await one(`insert into business_ops_articles(organization_id,kind,department,title,body,workflow_template_ids) values($1,'procedure','Compras','Alta de proveedor','Pasos para validar proveedor',array[$2]::uuid[]) returning id`,[org,tpl])).id;
await db.query(`update business_ops_articles set body='Pasos v2 validar RFC' where id=$1`,[art]);
await db.query(`update business_ops_articles set status='in_review' where id=$1`,[art]);
await rejects(db.query(`update business_ops_articles set status='published' where id=$1`,[art]),/FORBIDDEN/);
await as(beto);assert.equal((await all(`select * from business_ops_articles`)).length,0);
await as(lead);await db.query(`update business_ops_articles set status='published' where id=$1`,[art]);
await as(beto);
assert.equal((await all(`select id from business_ops_articles where search @@ plainto_tsquery('simple','rfc')`)).length,1);
await rejects(db.query(`update business_ops_articles set body='x' where id=$1`,[art]),/row-level security|FORBIDDEN/).catch(async()=>{const r=await db.query(`update business_ops_articles set body='x' where id=$1`,[art]);assert.equal(r.affectedRows,0);});
await as(lead);
assert.deepEqual((await all(`select version from business_ops_article_versions where article_id=$1 order by version`,[art])).map(r=>r.version),[1,2]);
assert.ok((await one(`select review_due_at from business_ops_articles where id=$1`,[art])).review_due_at);
const own=(await one(`insert into business_ops_articles(organization_id,title) values($1,'Guía de líder') returning id`,[org])).id;
await db.query(`update business_ops_articles set status='in_review' where id=$1`,[own]);
await rejects(db.query(`update business_ops_articles set status='published' where id=$1`,[own]),/EDITORIAL_REVIEW_REQUIRED/);
await as(owner);assert.equal((await one(`select count(*)::int n from business_ops_events where event_type='knowledge.article.published'`)).n,1);
await as(outsider);await rejects(db.query(`insert into business_ops_articles(organization_id,title,related_article_ids) values($1,'x',array[$2]::uuid[])`,[other,art]),/INVALID_RELATION/);
pass('knowledge: versionado, revisión editorial por otra persona, búsqueda, visibilidad y relaciones sólo de la misma organización');

// ── Onboarding
await as(lead);
const otpl=(await one(`insert into business_ops_onboarding_templates(organization_id,position_key,name,tasks) values($1,'customer_support','Soporte N1','[{"title":"Contrato firmado","phase":"day1","area":"hr","kind":"document","requires_evidence":true},{"title":"Cuenta de correo","phase":"day1","area":"it","kind":"tool"},{"title":"Leer manual","phase":"d30","area":"employee"},{"title":"Revisión 90 días","phase":"d90","area":"manager"}]') returning id`,[org])).id;
const ob=(await one(`select business_ops_start_onboarding($1,$2,$3,current_date,$4,$5,$6) id`,[org,beto,otpl,owner,lead,lead])).id;
const otasks=await all(`select id,title,area,owner_id from business_ops_onboarding_tasks where onboarding_id=$1`,[ob]);
assert.equal(otasks.length,4);assert.equal(otasks.find(t=>t.area==='employee').owner_id,beto);
await as(beto);
assert.equal((await all(`select * from business_ops_onboarding_tasks where onboarding_id=$1`,[ob])).length,4);
await db.query(`update business_ops_onboarding_tasks set done_at=now() where id=$1`,[otasks.find(t=>t.area==='employee').id]);
await rejects(db.query(`update business_ops_onboarding_tasks set done_at=now() where id=$1`,[otasks.find(t=>t.area==='it').id]),/FORBIDDEN/);
await as(ana);assert.equal((await all(`select * from business_ops_onboardings`)).length,0);
await as(owner);
await rejects(db.query(`update business_ops_onboarding_tasks set done_at=now() where id=$1`,[otasks.find(t=>t.area==='hr').id]),/EVIDENCE_REQUIRED/);
await db.query(`update business_ops_onboarding_tasks set evidence_path=$2,evidence_name='contrato.pdf',done_at=now() where id=$1`,[otasks.find(t=>t.area==='hr').id,`${org}/onboarding/${ob}/${id()}`]);
await rejects(db.query(`update business_ops_onboardings set status='completed' where id=$1`,[ob]),/TASKS_PENDING/);
await db.query(`update business_ops_onboarding_tasks set done_at=now() where onboarding_id=$1 and done_at is null`,[ob]);
await db.query(`update business_ops_onboardings set status='completed',confirmation_note='Integrado' where id=$1`,[ob]);
assert.equal((await one(`select integration_confirmed_by from business_ops_onboardings where id=$1`,[ob])).integration_confirmed_by,owner);
assert.equal((await one(`select count(*)::int n from business_ops_events where event_type='onboarding.completed'`)).n,1);
pass('onboarding: plantilla por puesto, responsables RH/TI, evidencias obligatorias, empleado sólo tareas propias, confirmación final');

// ── Coverage
await as(lead);
const role=(await one(`insert into business_ops_critical_roles(organization_id,name,criticality,holder_id,competencies) values($1,'Tesorería','high',$2,array['conciliación']) returning id`,[org,ana])).id;
await rejects(db.query(`update business_ops_critical_roles set backup_ids=array[$2]::uuid[] where id=$1`,[role,outsider]),/NOT_A_MEMBER/);
await db.query(`update business_ops_critical_roles set backup_ids=array[$2]::uuid[],knowledge_article_ids=array[$3]::uuid[] where id=$1`,[role,beto,art]);
await db.query(`select business_ops_record_coverage_risk($1,$2,'all_absent')`,[org,role]);
await db.query(`select business_ops_record_coverage_risk($1,$2,'all_absent')`,[org,role]);
await rejects(db.query(`select business_ops_record_coverage_risk($1,$2,'salud')`,[org,role]),/INVALID_REASON/);
await as(owner);assert.equal((await one(`select count(*)::int n from business_ops_events where event_type='coverage.risk.detected'`)).n,2);
await as(ana);
await rejects(db.query(`update business_ops_critical_roles set holder_id=$2 where id=$1`,[role,beto]).then(r=>{if(!r.affectedRows)throw Error('row-level security');}),/row-level security/);
await db.query(`insert into business_ops_absences(organization_id,user_id,starts_on,ends_on) values($1,$2,current_date,current_date+3)`,[org,ana]);
await rejects(db.query(`insert into business_ops_absences(organization_id,user_id,starts_on,ends_on) values($1,$2,current_date,current_date+3)`,[org,beto]),/row-level security/);
await as(beto);assert.equal((await all(`select id,organization_id,user_id,starts_on,ends_on,kind,created_by,created_at,updated_at from business_ops_absences`)).length,0);
await as(lead);assert.equal((await all(`select id,organization_id,user_id,starts_on,ends_on,kind,created_by,created_at,updated_at from business_ops_absences`)).length,1);
pass('coverage: suplentes miembros, riesgos sin duplicar y con razones acotadas; ausencias visibles sólo a líderes y a la persona');

// ── Team Pulse
await as(lead);
await db.query(`insert into business_ops_pulse_snapshots(organization_id,taken_by,metrics) values($1,$2,'{"open":3}')`,[org,lead]);
await as(ana);
await rejects(db.query(`insert into business_ops_pulse_snapshots(organization_id,taken_by,metrics) values($1,$2,'{"open":3}')`,[org,ana]),/row-level security/);
assert.equal((await all(`select * from business_ops_pulse_snapshots`)).length,0);
pass('team pulse: cortes históricos sólo líderes');

// ── Membresía inactiva pierde acceso
await db.exec('reset role');await db.query(`update organization_memberships set active=false where user_id=$1`,[beto]);await db.exec('set role authenticated');
await as(beto);assert.equal((await all(`select * from business_ops_handoffs`)).length,0);assert.equal((await all(`select * from business_ops_tasks`)).length,0);
pass('membresía desactivada: acceso revocado inmediatamente');
await as(ana);assert.deepEqual((await all(`select display_name from business_ops_directory($1)`,[org])).map(r=>r.display_name),['Ana','Lía','Olga']);
assert.equal((await all(`select * from business_ops_directory($1)`,[other])).length,0);
pass('directorio: sólo miembros activos de la propia organización');
console.log('ALL BUSINESS OPS DB CHECKS PASSED');
