// PGlite check for Garciloga 360° Prompt 1 (learning ecosystem): flags/plan gates, tenant isolation,
// partner isolation, editorial review, progress idempotency, Pulse, Live seats, Launchpad, Guilds and Offline.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [OWNER,EDITOR,MANAGER,LEARNER,PARTNER,OUTSIDER,ORG,ORG2,TEAM]=[1,2,3,4,5,6,10,11,20].map(id);
let checks=0;const check=async(name,fn)=>{await fn();checks++;console.log('PASS',name);};
async function as(role,user,fn){await db.exec(`begin; set local role ${role}; set local "request.jwt.claim.sub"='${user}';`);try{const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}}
async function rejected(fn,code){let message='';try{await fn();}catch(e){message=String(e.message);}assert.ok(message,'expected rejection');if(code)assert.match(message,new RegExp(code));}
const q=async(sql,params)=>(await db.query(sql,params)).rows;
const svc=(sql,params)=>as('service_role',OWNER,()=>q(sql,params));
const one=async(sql,params)=>Object.values((await svc(sql,params))[0])[0];
const save=(actor,module,kind,fields,org=ORG,item=null)=>one(`select public.eco_save_item($1,$2,$3,$4,$5,$6::jsonb)`,[org,actor,item,module,kind,JSON.stringify(fields)]);
const tr=(actor,item,action)=>one(`select public.eco_transition_item($1,$2,$3,$4)`,[ORG,actor,item,action]);
try{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema codezero_private;
 grant usage on schema auth,codezero_private,public to authenticated,service_role;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); grant select on auth.users to service_role;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key references auth.users,status text not null default 'active');
 create table public.organizations(id uuid primary key,active boolean not null default true);
 create table public.organization_contracts(organization_id uuid primary key,plan_name text,valid_until timestamptz,active boolean);
 create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid references public.profiles,role text,active boolean not null default true,can_brand boolean not null default false,member_kind text not null default 'employee',learning_position_key text,reports_to uuid,primary key(organization_id,user_id));
 create table public.organization_teams(id uuid primary key,organization_id uuid not null,name text,unique(organization_id,id));
 create table public.organization_team_members(organization_id uuid,team_id uuid,user_id uuid,primary key(team_id,user_id));
 create table public.organization_audit_log(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
 create table public.user_inbox_notifications(id uuid primary key default gen_random_uuid(),user_id uuid,dedupe_key text,category text,title text,href text,unique(user_id,dedupe_key));
 create function public.notify_in_app(p_user uuid,p_dedupe text,p_category text,p_title text,p_href text) returns uuid language plpgsql set search_path='' as $f$
 declare n uuid; begin insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href) values(p_user,p_dedupe,p_category,p_title,p_href) on conflict do nothing returning id into n; return n; end $f$;
 create function codezero_private.can_edit_academy(p_org uuid,p_actor uuid) returns boolean language sql stable set search_path='' as $f$
  select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and p.status='active' and (m.role in('owner','admin') or m.can_brand)) $f$;
 create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean,primary key(organization_id,viewer_id,target_id));
 create table public.learning_activity_catalog(id bigint primary key,title text,competencies text[],active boolean default true);
 create table public.learning_assignments(organization_id uuid,user_id uuid,activity_key text,activity_type text,activity_id bigint,title text,competency text,due_at timestamptz,primary key(organization_id,user_id,activity_key));
 create table public.organization_invitations(id uuid primary key default gen_random_uuid(),organization_id uuid,email text,role text,created_by uuid,accepted_user_id uuid,accepted_at timestamptz);
 create function public.create_company_invitation(p_org uuid,p_actor uuid,p_email text,p_role text,p_reports uuid,p_team uuid) returns uuid language plpgsql set search_path='' as $f$
 declare i uuid; begin insert into public.organization_invitations(organization_id,email,role,created_by) values(p_org,p_email,p_role,p_actor) returning id into i; return i; end $f$;
 create table public.notification_outbox(id uuid primary key default gen_random_uuid(),dedupe_key text unique,template text,category text,recipient_user_id uuid,recipient_email text,body_text text);
 create function public.notify_email(p_dedupe text,p_template text,p_category text,p_user uuid,p_email text,p_sender text,p_subject text,p_body text) returns uuid language plpgsql set search_path='' as $f$
 declare o uuid; begin insert into public.notification_outbox(dedupe_key,template,category,recipient_user_id,recipient_email,body_text) values(p_dedupe,p_template,p_category,p_user,p_email,p_body) on conflict(dedupe_key) do nothing returning id into o; return o; end $f$;
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); grant usage on schema storage to service_role; grant select on storage.buckets to service_role;
 create table public.ops_schedules(kind text primary key,every_minutes integer,offset_minutes integer,priority integer);
 grant select on all tables in schema public,codezero_private to service_role; grant insert,update,delete on all tables in schema public to service_role;`);
 await db.exec(fs.readFileSync('supabase/migrations/20261024150000_internal_credentials.sql','utf8'));
 for(const f of ['20261026090000_learning_ecosystem_360.sql','20261026100000_learning_ecosystem_automation.sql','20261026110000_learning_ecosystem_assets.sql','20261026120000_learning_ecosystem_credentials.sql','20261026130000_learning_ecosystem_partner_invites.sql','20261026140000_learning_ecosystem_public_guilds.sql','20261026150000_learning_ecosystem_pulse_live.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
 await db.exec(`insert into auth.users values('${OWNER}'),('${EDITOR}'),('${MANAGER}'),('${LEARNER}'),('${PARTNER}'),('${OUTSIDER}');
 insert into public.profiles(id) select id from auth.users;
 insert into public.organizations values('${ORG}'),('${ORG2}');
 insert into public.organization_contracts values('${ORG}','pro',now()+interval '30 days',true),('${ORG2}','enterprise',now()+interval '30 days',true);
 insert into public.organization_memberships(organization_id,user_id,role,can_brand,member_kind,learning_position_key) values
  ('${ORG}','${OWNER}','owner',false,'employee',null),('${ORG}','${EDITOR}','learner',true,'employee',null),('${ORG}','${MANAGER}','manager',false,'employee',null),
  ('${ORG}','${LEARNER}','learner',false,'employee','support'),('${ORG}','${PARTNER}','learner',false,'partner',null),('${ORG2}','${OUTSIDER}','owner',false,'employee',null);
 insert into public.organization_teams values('${TEAM}','${ORG}','Soporte');
 insert into public.organization_team_members values('${ORG}','${TEAM}','${LEARNER}');`);

 await check('modules are off by default, plan gate rejects enterprise-only Partner on a pro contract, admins only',async()=>{
  await rejected(()=>save(OWNER,'studio','course',{title:'Curso base'}),'MODULE_DISABLED');
  await rejected(()=>one(`select public.eco_set_module($1,$2,'studio',true)`,[ORG,LEARNER]),'FORBIDDEN');
  await rejected(()=>one(`select public.eco_set_module($1,$2,'partner',true)`,[ORG,OWNER]),'PLAN_REQUIRED');
  for(const m of ['studio','knowledge','pulse','live','launchpad','guilds','offline','ai_readiness','language'])await one(`select public.eco_set_module($1,$2,$3,true)`,[ORG,OWNER,m]);
  await svc(`update public.organization_contracts set plan_name='enterprise' where organization_id=$1`,[ORG]);
  assert.equal(await one(`select public.eco_set_module($1,$2,'partner',true)`,[ORG,OWNER]),true);
 });
 let course,lesson,article,micro,session,template,guild,portal,partnerCourse;
 await check('Studio: editors create hierarchy, learners cannot edit, drafts invisible to learners, publish creates version',async()=>{
  const academy=await save(EDITOR,'studio','academy',{title:'Academia de soporte'});
  course=await save(EDITOR,'studio','course',{title:'Atención al cliente',parent_id:academy,competency_keys:['empathy']});
  lesson=await save(EDITOR,'studio','lesson',{title:'Primer contacto',parent_id:course,prerequisites:[course],content:{body:'Saluda y confirma el problema.'}});
  await rejected(()=>save(LEARNER,'studio','course',{title:'Intruso'}),'FORBIDDEN');
  await rejected(()=>save(EDITOR,'studio','course',{title:'Padre ajeno',parent_id:id(999)}),'INVALID_PARENT');
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_items where id=$1`,[course]))).length,0);
  assert.equal(await tr(EDITOR,course,'publish'),'published');assert.equal(await tr(EDITOR,lesson,'publish'),'published');
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_items where id=$1`,[course]))).length,1);
  assert.equal(await one(`select count(*)::int from public.eco_item_versions where item_id=$1`,[course]),1);
  await rejected(()=>tr(EDITOR,course,'publish'),'INVALID_TRANSITION');
 });
 await check('tenant isolation: another organization cannot read, edit or assign',async()=>{
  assert.equal((await as('authenticated',OUTSIDER,()=>q(`select id from public.eco_items where organization_id=$1`,[ORG]))).length,0);
  await rejected(()=>save(OUTSIDER,'studio','course',{title:'Toma'},ORG,course),'FORBIDDEN');
  await rejected(()=>one(`select public.eco_assign($1,$2,$3,'user',$4,null)`,[ORG,OUTSIDER,course,LEARNER]),'FORBIDDEN');
 });
 await check('Knowledge Hub: needs review by a different editor; approval keeps version history with approver',async()=>{
  article=await save(EDITOR,'knowledge','procedure',{title:'Reembolsos',content:{body:'Paso 1. Verifica la compra.'},review_due:'2027-01-01',tags:['finanzas']});
  await rejected(()=>tr(EDITOR,article,'publish'),'INVALID_TRANSITION');
  assert.equal(await tr(EDITOR,article,'submit'),'in_review');
  await rejected(()=>tr(EDITOR,article,'approve'),'SELF_APPROVAL');
  assert.equal(await tr(OWNER,article,'approve'),'published');
  const v=await svc(`select published_by,approved_by from public.eco_item_versions where item_id=$1`,[article]);
  assert.deepEqual([v[0].published_by,v[0].approved_by],[EDITOR,OWNER]);
 });
 await check('assignment by position notifies reachable people only; progress honours prerequisites and is idempotent',async()=>{
  assert.equal(await one(`select public.eco_assign($1,$2,$3,'position','support',null)`,[ORG,MANAGER,course]),1);
  assert.equal(await one(`select count(*)::int from public.user_inbox_notifications where user_id=$1 and category='assignment'`,[LEARNER]),1);
  await rejected(()=>one(`select public.eco_record_progress($1,$2,$3,'completed',null,'{}',null,null)`,[ORG,LEARNER,lesson]),'PREREQUISITES_PENDING');
  const op=id(501);
  assert.equal(await one(`select public.eco_record_progress($1,$2,$3,'completed',90,'{}','offline',$4)`,[ORG,LEARNER,course,op]),'COMPLETED');
  assert.equal(await one(`select public.eco_record_progress($1,$2,$3,'completed',90,'{}','offline',$4)`,[ORG,LEARNER,course,op]),'COMPLETED');
  await rejected(()=>one(`select public.eco_record_progress($1,$2,$3,'completed',90,'{}','offline',$4)`,[ORG,MANAGER,course,op]),'OP_CONFLICT');
  assert.equal(await one(`select public.eco_record_progress($1,$2,$3,'in_progress',10,'{}','online',null)`,[ORG,LEARNER,course]),'ALREADY_COMPLETED');
  const p=await svc(`select status,score from public.eco_progress where item_id=$1 and user_id=$2`,[course,LEARNER]);
  assert.equal(p[0].status,'completed');assert.equal(Number(p[0].score),90);
 });
 await check('rubric grading: managers grade others, never themselves, and the learner is notified',async()=>{
  await rejected(()=>one(`select public.eco_grade($1,$2,$3,$4,80,'[3,3]')`,[ORG,LEARNER,course,LEARNER]),'FORBIDDEN');
  assert.equal(Number(await one(`select public.eco_grade($1,$2,$3,$4,76.9,'[3,7]')`,[ORG,MANAGER,course,LEARNER])),76.9);
  assert.equal(await one(`select answers->'rubric_points'->>1 from public.eco_progress where item_id=$1 and user_id=$2`,[course,LEARNER]),'7');
  assert.equal(await one(`select count(*)::int from public.user_inbox_notifications where user_id=$1 and category='review'`,[LEARNER]),1);
 });
 await check('offline cannot credit high-integrity content; grants expire and are revoked on retire',async()=>{
  const exam=await save(EDITOR,'studio','course',{title:'Examen final',content:{high_integrity:true}});await tr(EDITOR,exam,'publish');
  assert.equal(await one(`select public.eco_record_progress($1,$2,$3,'completed',100,'{}','offline',null)`,[ORG,LEARNER,exam]),'SERVER_VALIDATION_REQUIRED');
  assert.equal(await one(`select count(*)::int from public.eco_progress where item_id=$1`,[exam]),0);
  await one(`select public.eco_offline_grant($1,$2,$3,90)`,[ORG,LEARNER,article]);
  const g=await svc(`select expires_at<=now()+interval '30 days 1 minute' ok from public.eco_offline_grants where item_id=$1`,[article]);assert.equal(g[0].ok,true);
  await tr(EDITOR,article,'retire');
  assert.equal(await one(`select (revoked_at is not null) from public.eco_offline_grants where item_id=$1`,[article]),true);
 });
 await check('Pulse: spaced review grows interval on success and resets on failure',async()=>{
  micro=await save(EDITOR,'pulse','micro',{title:'Escucha activa en 60 segundos',content:{question:'¿Qué haces primero?'}});await tr(EDITOR,micro,'publish');
  await one(`select public.eco_pulse_review($1,$2,$3,5)`,[ORG,LEARNER,micro]);
  await one(`select public.eco_pulse_review($1,$2,$3,4)`,[ORG,LEARNER,micro]);
  await one(`select public.eco_pulse_review($1,$2,$3,4)`,[ORG,LEARNER,micro]);
  const c=await svc(`select interval_days,reps from public.eco_pulse_cards where item_id=$1 and user_id=$2`,[micro,LEARNER]);
  assert.equal(c[0].reps,3);assert.ok(c[0].interval_days>3);
  await one(`select public.eco_pulse_review($1,$2,$3,1)`,[ORG,LEARNER,micro]);
  const r=await svc(`select interval_days,reps,lapses from public.eco_pulse_cards where item_id=$1 and user_id=$2`,[micro,LEARNER]);
  assert.deepEqual([r[0].interval_days,r[0].reps,r[0].lapses],[1,0,1]);
 });
 await check('Live: capacity, waitlist promotion with notification, attendance by managers only',async()=>{
  session=await save(EDITOR,'live','session',{title:'Taller de escalamiento',starts_at:new Date(Date.now()+86400000).toISOString(),duration_minutes:60,capacity:1,meeting_url:'https://meet.example.com/abc'});
  await tr(EDITOR,session,'publish');
  assert.equal(await one(`select public.eco_session_register($1,$2,$3,'register')`,[ORG,LEARNER,session]),'registered');
  assert.equal(await one(`select public.eco_session_register($1,$2,$3,'register')`,[ORG,MANAGER,session]),'waitlisted');
  await one(`select public.eco_session_register($1,$2,$3,'cancel')`,[ORG,LEARNER,session]);
  assert.equal(await one(`select status from public.eco_session_seats where item_id=$1 and user_id=$2`,[session,MANAGER]),'registered');
  assert.equal(await one(`select count(*)::int from public.user_inbox_notifications where user_id=$1 and category='workshop'`,[MANAGER]),1);
  await rejected(()=>one(`select public.eco_session_attendance($1,$2,$3,$4,true)`,[ORG,LEARNER,session,MANAGER]),'FORBIDDEN');
  assert.equal(await one(`select public.eco_session_attendance($1,$2,$3,$4,true)`,[ORG,OWNER,session,MANAGER]),'attended');
  await rejected(()=>save(EDITOR,'live','session',{title:'Enlace inseguro',starts_at:new Date().toISOString(),duration_minutes:30,meeting_url:'javascript:alert(1)'}));
 });
 await check('Launchpad: plan from template, dependencies block completion, blocked tasks alert the manager, plan completes',async()=>{
  template=await save(EDITOR,'launchpad','template',{title:'Incorporación soporte',content:{tasks:[{title:'Accesos',phase:30,day:1,owner:'manager'},{title:'Primer ticket',phase:30,day:5,depends_on:0},{title:'Revisión 60',phase:60,day:60,owner:'manager'}]}});
  await tr(EDITOR,template,'publish');
  const plan=await one(`select public.eco_launch_start($1,$2,$3,$4,$5,'2026-11-02')`,[ORG,MANAGER,template,LEARNER,MANAGER]);
  await rejected(()=>one(`select public.eco_launch_start($1,$2,$3,$4,$5,null)`,[ORG,MANAGER,template,LEARNER,MANAGER]),'PLAN_EXISTS');
  await rejected(()=>one(`select public.eco_launch_start($1,$2,$3,$4,null,null)`,[ORG,MANAGER,template,PARTNER]),'INVALID_TARGET');
  const tasks=await svc(`select id,position,due_on::text from public.eco_launch_tasks where plan_id=$1 order by position`,[plan]);
  assert.equal(tasks[1].due_on,'2026-11-07');
  await rejected(()=>one(`select public.eco_launch_task($1,$2,$3,'done',null)`,[ORG,LEARNER,tasks[1].id]),'DEPENDENCY_PENDING');
  await rejected(()=>one(`select public.eco_launch_task($1,$2,$3,'done',null)`,[ORG,LEARNER,tasks[0].id]),'FORBIDDEN');
  await one(`select public.eco_launch_task($1,$2,$3,'block','Sin laptop')`,[ORG,LEARNER,tasks[1].id]);
  assert.equal(await one(`select count(*)::int from public.user_inbox_notifications where user_id=$1 and dedupe_key like 'eco-block:%'`,[MANAGER]),1);
  for(const t of tasks)await one(`select public.eco_launch_task($1,$2,$3,'done',null)`,[ORG,MANAGER,t.id]);
  assert.equal(await one(`select state from public.eco_launch_plans where id=$1`,[plan]),'completed');
 });
 await check('Partner Academy: partners see only their portal and partner-audience items, never internal content',async()=>{
  portal=await save(EDITOR,'partner','portal',{title:'Portal distribuidores',audience:'partners'});await tr(EDITOR,portal,'publish');
  partnerCourse=await save(EDITOR,'partner','cohort',{title:'Cohorte noviembre',parent_id:portal,audience:'partners'});await tr(EDITOR,partnerCourse,'publish');
  const internal=await save(EDITOR,'partner','portal',{title:'Portal interno',audience:'partners'});await tr(EDITOR,internal,'publish');
  const seen=()=>as('authenticated',PARTNER,()=>q(`select id from public.eco_items order by title`)).then(r=>r.map(x=>x.id));
  assert.deepEqual(await seen(),[]);
  await rejected(()=>one(`select public.eco_portal_member($1,$2,$3,$4,null,false)`,[ORG,EDITOR,portal,LEARNER]),'NOT_PARTNER');
  await one(`select public.eco_portal_member($1,$2,$3,$4,$5,false)`,[ORG,EDITOR,portal,PARTNER,partnerCourse]);
  const ids=await seen();
  assert.ok(ids.includes(portal)&&ids.includes(partnerCourse));assert.ok(!ids.includes(internal)&&!ids.includes(course)&&!ids.includes(micro));
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_items where id=$1`,[portal]))).length,0);
  await rejected(()=>one(`select public.eco_record_progress($1,$2,$3,'completed',null,'{}',null,null)`,[ORG,PARTNER,course]),'FORBIDDEN');
 });
 await check('Guilds: private communities isolated, replies notify, reports and moderation hide posts, partners excluded',async()=>{
  guild=await save(EDITOR,'guilds','guild',{title:'Guild de soporte',content:{visibility:'private'}});await tr(EDITOR,guild,'publish');
  await rejected(()=>one(`select public.eco_guild_join($1,$2,$3,false)`,[ORG,LEARNER,guild]),'PRIVATE_GUILD');
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_items where id=$1`,[guild]))).length,0);
  await one(`select public.eco_guild_add($1,$2,$3,$4,'member')`,[ORG,EDITOR,guild,LEARNER]);
  await one(`select public.eco_guild_add($1,$2,$3,$4,'moderator')`,[ORG,EDITOR,guild,MANAGER]);
  await rejected(()=>one(`select public.eco_guild_add($1,$2,$3,$4,'member')`,[ORG,EDITOR,guild,PARTNER]),'INVALID_TARGET');
  const post=await one(`select public.eco_post($1,$2,$3,null,'Duda de SLA','¿Cómo priorizan tickets VIP?',null)`,[ORG,LEARNER,guild]);
  await one(`select public.eco_post($1,$2,$3,$4,null,'Usamos matriz impacto/urgencia.','https://wiki.example.com/sla')`,[ORG,MANAGER,guild,post]);
  assert.equal(await one(`select count(*)::int from public.user_inbox_notifications where user_id=$1 and category='message'`,[LEARNER]),1);
  await rejected(()=>one(`select public.eco_post($1,$2,$3,null,'Hola','hola a todos',null)`,[ORG,PARTNER,guild]),'FORBIDDEN');
  await one(`select public.eco_report_post($1,$2,$3,'Contenido fuera de tema')`,[ORG,MANAGER,post]);
  await rejected(()=>one(`select public.eco_moderate_post($1,$2,$3,true)`,[ORG,LEARNER,post]),'FORBIDDEN');
  await one(`select public.eco_moderate_post($1,$2,$3,true)`,[ORG,MANAGER,post]);
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_posts where id=$1`,[post]))).length,0);
  assert.equal(await one(`select count(*)::int from public.eco_post_reports where post_id=$1 and resolved_at is not null`,[post]),1);
 });
 await check('eco.daily: auto Launchpad by position, Live 24 h and overdue review reminders, Pulse at chosen hour; idempotent',async()=>{
  const NEW=id(7);
  await db.query(`insert into auth.users values($1)`,[NEW]);await db.query(`insert into public.profiles(id) values($1)`,[NEW]);
  await db.query(`insert into public.organization_memberships(organization_id,user_id,role,learning_position_key,reports_to) values($1,$2,'learner','agent',$3)`,[ORG,NEW,MANAGER]);
  const tpl=await save(EDITOR,'launchpad','template',{title:'Alta de agentes',position_keys:['agent'],content:{tasks:[{title:'Accesos',phase:30,day:2,owner:'manager'}]}});
  await tr(EDITOR,tpl,'publish');
  await rejected(()=>one(`select public.eco_set_auto_assign($1,$2,$3,true)`,[ORG,LEARNER,tpl]),'FORBIDDEN');
  await one(`select public.eco_set_auto_assign($1,$2,$3,true)`,[ORG,EDITOR,tpl]);
  const soon=await save(EDITOR,'live','session',{title:'Sesión de mañana',starts_at:new Date(Date.now()+3*3600000).toISOString(),duration_minutes:30});await tr(EDITOR,soon,'publish');
  await one(`select public.eco_session_register($1,$2,$3,'register')`,[ORG,LEARNER,soon]);
  const kb=await save(EDITOR,'knowledge','article',{title:'Política vieja',review_due:'2020-01-01'});await tr(EDITOR,kb,'submit');await tr(OWNER,kb,'approve');
  await one(`select public.eco_set_module($1,$2,'pulse',true)`,[ORG,OWNER]);
  const fresh=await save(EDITOR,'pulse','micro',{title:'Nueva microlección'});await tr(EDITOR,fresh,'publish');
  const hour=new Date().getUTCHours();await one(`select public.eco_pulse_set_preferences($1,3,$2)`,[LEARNER,hour]);
  const r=await one(`select public.eco_daily(now())`);
  assert.deepEqual([r.launch,r.live,r.review,r.pulse],[1,1,1,1]);
  const plan=await svc(`select manager_id from public.eco_launch_plans where user_id=$1`,[NEW]);assert.equal(plan[0].manager_id,MANAGER);
  assert.deepEqual(await one(`select public.eco_daily(now())`),{pulse:0,pulse_email:0,live:0,review:0,launch:0});
  assert.equal(await one(`select count(*)::int from public.ops_schedules where kind='eco.daily'`),1);
 });
 await check('assets: private bucket, editors only, path bound to the organization, visible only with the item',async()=>{
  assert.deepEqual((await svc(`select public,allowed_mime_types from storage.buckets where id='eco-assets'`))[0],{public:false,allowed_mime_types:['application/pdf','image/webp']});
  const sha='a'.repeat(64);
  await rejected(()=>one(`select public.eco_add_asset($1,$2,$3,'x.pdf','application/pdf',10,$4,$5)`,[ORG,LEARNER,course,sha,`${ORG}/${id(801)}.pdf`]),'FORBIDDEN');
  await rejected(()=>one(`select public.eco_add_asset($1,$2,$3,'x.pdf','application/pdf',10,$4,$5)`,[ORG,EDITOR,course,sha,`${ORG2}/${id(802)}.pdf`]),'INVALID_ITEM');
  const asset=await one(`select public.eco_add_asset($1,$2,$3,'Guía.pdf','application/pdf',10,$4,$5)`,[ORG,EDITOR,course,sha,`${ORG}/${id(803)}.pdf`]);
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_assets where id=$1`,[asset]))).length,1);
  assert.equal((await as('authenticated',OUTSIDER,()=>q(`select id from public.eco_assets where id=$1`,[asset]))).length,0);
  assert.equal((await as('authenticated',PARTNER,()=>q(`select id from public.eco_assets where id=$1`,[asset]))).length,0);
  assert.equal(await one(`select public.eco_remove_asset($1,$2,$3)`,[ORG,EDITOR,asset]),`${ORG}/${id(803)}.pdf`);
 });
 await check('Studio credential: eligibility from lessons, awarded only by another manager with access, never self',async()=>{
  await db.query(`insert into codezero_private.organization_access values($1,$2,$3,true)`,[ORG,MANAGER,LEARNER]);
  const cred=await one(`select public.define_internal_credential($1,$2,'Soporte nivel 1','Atención de primer contacto con criterio.',12,'{}')`,[ORG,OWNER]);
  const c2=await save(EDITOR,'studio','course',{title:'Curso con credencial',content:{credential_id:cred}});
  const l1=await save(EDITOR,'studio','lesson',{title:'Lección A',parent_id:c2});const l2=await save(EDITOR,'studio','lesson',{title:'Lección B',parent_id:c2});
  for(const x of [c2,l1,l2])await tr(EDITOR,x,'publish');
  await one(`select public.eco_record_progress($1,$2,$3,'completed',null,'{}','online',null)`,[ORG,LEARNER,l1]);
  await rejected(()=>one(`select public.eco_award_course_credential($1,$2,$3,$4)`,[ORG,MANAGER,c2,LEARNER]),'NOT_ELIGIBLE');
  await one(`select public.eco_record_progress($1,$2,$3,'completed',null,'{}','online',null)`,[ORG,LEARNER,l2]);
  await rejected(()=>one(`select public.eco_award_course_credential($1,$2,$3,$4)`,[ORG,LEARNER,c2,LEARNER]),'SELF_AWARD');
  await rejected(()=>one(`select public.eco_award_course_credential($1,$2,$3,$4)`,[ORG,OWNER,c2,LEARNER]),'FORBIDDEN_TARGET');
  const award=await one(`select public.eco_award_course_credential($1,$2,$3,$4)`,[ORG,MANAGER,c2,LEARNER]);
  assert.match(await one(`select evidence_note from public.organization_credential_awards where id=$1`,[award]),/Curso con credencial/);
  await rejected(()=>one(`select public.eco_award_course_credential($1,$2,$3,$4)`,[ORG,MANAGER,course,LEARNER]),'NO_CREDENTIAL');
 });
 await check('partner invite by email: editors only, applied once on acceptance, joins portal as partner',async()=>{
  const NEWP=id(8);
  await rejected(()=>one(`select public.eco_invite_partner($1,$2,$3,'socio@x.mx',null)`,[ORG,LEARNER,portal]),'FORBIDDEN');
  const inv=await one(`select public.eco_invite_partner($1,$2,$3,'Socio@X.mx',$4)`,[ORG,EDITOR,portal,partnerCourse]);
  assert.equal(await one(`select email from public.organization_invitations where id=$1`,[inv]),'socio@x.mx');
  assert.equal(await one(`select public.eco_apply_portal_invites(null)`),0);
  await db.query(`insert into auth.users values($1)`,[NEWP]);await db.query(`insert into public.profiles(id) values($1)`,[NEWP]);
  await db.query(`insert into public.organization_memberships(organization_id,user_id,role) values($1,$2,'learner')`,[ORG,NEWP]);
  await db.query(`update public.organization_invitations set accepted_user_id=$2,accepted_at=now() where id=$1`,[inv,NEWP]);
  assert.equal(await one(`select public.eco_apply_portal_invites($1)`,[ORG]),1);
  assert.equal(await one(`select public.eco_apply_portal_invites($1)`,[ORG]),0);
  assert.equal(await one(`select member_kind from public.organization_memberships where user_id=$1`,[NEWP]),'partner');
  assert.equal(await one(`select cohort_id from public.eco_portal_members where portal_id=$1 and user_id=$2`,[portal,NEWP]),partnerCourse);
 });
 await check('public network guilds: admin-only, visible across companies to employees with Guilds, never to partners; external authors post; moderation stays home',async()=>{
  await rejected(()=>save(EDITOR,'guilds','guild',{title:'Red de soporte',content:{visibility:'public'}}),'PUBLIC_GUILD_ADMIN_ONLY');
  const pub=await save(OWNER,'guilds','guild',{title:'Red de soporte',content:{visibility:'public'},audience:'all'});await tr(OWNER,pub,'publish');
  assert.equal(await one(`select audience from public.eco_items where id=$1`,[pub]),'employees');
  const outsiderSees=()=>as('authenticated',OUTSIDER,()=>q(`select id from public.eco_items where id=$1`,[pub])).then(r=>r.length);
  assert.equal(await outsiderSees(),0);
  await one(`select public.eco_set_module($1,$2,'guilds',true)`,[ORG2,OUTSIDER]);
  assert.equal(await outsiderSees(),1);
  assert.equal((await as('authenticated',OUTSIDER,()=>q(`select id from public.eco_items where organization_id=$1 and id<>$2`,[ORG,pub]))).length,0);
  assert.equal((await as('authenticated',PARTNER,()=>q(`select id from public.eco_items where id=$1`,[pub]))).length,0);
  assert.equal(await one(`select public.eco_guild_join($1,$2,$3,false)`,[ORG,OUTSIDER,pub]),true);
  const post=await one(`select public.eco_post($1,$2,$3,null,'Pregunta abierta','¿Qué métricas de soporte usan?',null)`,[ORG,OUTSIDER,pub]);
  assert.equal(await one(`select author_org from public.eco_posts where id=$1`,[post]),ORG2);
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_posts where id=$1`,[post]))).length,1);
  await rejected(()=>one(`select public.eco_moderate_post($1,$2,$3,true)`,[ORG2,OUTSIDER,post]),'NOT_FOUND');
  await one(`select public.eco_moderate_post($1,$2,$3,true)`,[ORG,OWNER,post]);
  await rejected(()=>one(`select public.eco_post($1,$2,$3,null,'x','intento',null)`,[ORG,OUTSIDER,guild]),'FORBIDDEN');
 });
 await check('Live evaluation only for attendees; Pulse email reminder is opt-in, confirmed-only and once per day',async()=>{
  const past=await save(EDITOR,'live','session',{title:'Sesión con evaluación',starts_at:new Date(Date.now()+3600000).toISOString(),duration_minutes:30});await tr(EDITOR,past,'publish');
  await one(`select public.eco_session_register($1,$2,$3,'register')`,[ORG,LEARNER,past]);
  await rejected(()=>one(`select public.eco_record_progress($1,$2,$3,'completed',null,'{"text":"bien"}','online',null)`,[ORG,LEARNER,past]),'NOT_ATTENDED');
  await one(`select public.eco_session_attendance($1,$2,$3,$4,true)`,[ORG,OWNER,past,LEARNER]);
  assert.equal(await one(`select public.eco_record_progress($1,$2,$3,'completed',null,'{"text":"bien"}','online',null)`,[ORG,LEARNER,past]),'COMPLETED');
  await db.query(`update auth.users set email='l@x.mx',email_confirmed_at=now() where id=$1`,[LEARNER]);
  const fresh2=await save(EDITOR,'pulse','micro',{title:'Otra microlección'});await tr(EDITOR,fresh2,'publish');
  const hour=new Date().getUTCHours(),day=new Date(Date.now()+86400000).toISOString();
  await one(`select public.eco_pulse_set_preferences($1,3,$2,false)`,[LEARNER,hour]);
  let r=await one(`select public.eco_daily($1::timestamptz,'Garciloga <a@x.mx>','https://app.x.mx')`,[day]);assert.equal(r.pulse_email,0);
  await one(`select public.eco_pulse_set_preferences($1,3,$2,true)`,[LEARNER,hour]);
  const day2=new Date(Date.now()+2*86400000).toISOString();
  r=await one(`select public.eco_daily($1::timestamptz,'Garciloga <a@x.mx>','https://app.x.mx')`,[day2]);assert.equal(r.pulse_email,1);
  r=await one(`select public.eco_daily($1::timestamptz,'Garciloga <a@x.mx>','https://app.x.mx')`,[day2]);assert.equal(r.pulse_email,0);
  assert.match(await one(`select body_text from public.notification_outbox where template='eco.pulse'`),/app\.x\.mx\/teams\/.*\/eco\/pulse/);
 });
 await check('Partner offline: downloads only portal content, revoked when removed from the portal',async()=>{
  await rejected(()=>one(`select public.eco_offline_grant($1,$2,$3,7)`,[ORG,PARTNER,course]),'FORBIDDEN');
  assert.ok(await one(`select public.eco_offline_grant($1,$2,$3,7)`,[ORG,PARTNER,partnerCourse]));
  await one(`select public.eco_portal_member($1,$2,$3,$4,null,true)`,[ORG,EDITOR,portal,PARTNER]);
  assert.equal(await one(`select (revoked_at is not null) from public.eco_offline_grants where item_id=$1 and user_id=$2`,[partnerCourse,PARTNER]),true);
  assert.equal((await as('authenticated',PARTNER,()=>q(`select id from public.eco_items where id=$1`,[partnerCourse]))).length,0);
 });
 await check('authenticated role cannot call write functions or write tables directly',async()=>{
  await rejected(()=>as('authenticated',OWNER,()=>q(`select public.eco_set_module($1,$2,'studio',false)`,[ORG,OWNER])),'permission denied');
  await rejected(()=>as('authenticated',LEARNER,()=>q(`insert into public.eco_progress(organization_id,item_id,user_id,version,status) values($1,$2,$3,1,'completed')`,[ORG,micro,LEARNER])),'permission denied');
 });
 await check('disabling a module hides its content from learners immediately',async()=>{
  await one(`select public.eco_set_module($1,$2,'pulse',false)`,[ORG,OWNER]);
  assert.equal((await as('authenticated',LEARNER,()=>q(`select id from public.eco_items where id=$1`,[micro]))).length,0);
  await rejected(()=>one(`select public.eco_pulse_review($1,$2,$3,5)`,[ORG,LEARNER,micro]),'FORBIDDEN');
 });
 console.log(`learning ecosystem db check: ${checks} checks passed`);
}finally{await db.close();}
