// PGlite check for the AC-07/AC-08 follow-ups and production course assignments.
// Runs the three real migrations over a minimal stub of the tables they depend on.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [OWNER,MANAGER,LEARNER,OTHER,OUTSIDER,ORG,ORG2,TEAM,COURSE,VERSION,DRAFT_COURSE,WS]=[1,2,3,4,5,10,11,20,30,31,32,40].map(id);
let checks=0;const check=async(name,fn)=>{await fn();checks++;console.log('PASS',name);};
async function as(role,user,fn){await db.exec(`begin; set local role ${role}; set local "request.jwt.claim.sub"='${user}';`);try{const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}}
async function rejected(fn,code){let message='';try{await fn();}catch(e){message=String(e.message);}assert.ok(message,'expected rejection');if(code)assert.match(message,new RegExp(code));}
const migration=f=>fs.readFileSync('supabase/migrations/'+f,'utf8');
try{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema codezero_private;
 grant usage on schema auth,codezero_private,public to authenticated,service_role;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 grant select on auth.users to service_role;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key references auth.users,status text not null default 'active',deleted_at timestamptz);
 create table public.organizations(id uuid primary key,active boolean not null default true);
 create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid references public.profiles,role text,active boolean not null default true,primary key(organization_id,user_id));
 create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean,primary key(organization_id,viewer_id,target_id));
 create table public.organization_teams(id uuid primary key,organization_id uuid not null,name text,unique(organization_id,id));
 create table public.organization_team_members(organization_id uuid,team_id uuid,user_id uuid,primary key(team_id,user_id));
 create table public.organization_audit_log(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb);
 create table public.notice_preferences(user_id uuid primary key,disabled_types text[] not null default '{}',check(disabled_types<@array['assignment','review','weekly','invitation','ticket','message','mentoring','news']));
 create table public.notification_suppressions(email text,lifted_at timestamptz);
 create table public.notification_outbox(id uuid primary key default gen_random_uuid(),dedupe_key text unique,template text,category text not null check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations')),recipient_user_id uuid,recipient_email text,sender text,subject text,body_text text,state text);
 create table public.user_inbox_notifications(id uuid primary key default gen_random_uuid(),user_id uuid,dedupe_key text,category text not null check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations')),title text,href text not null check(href ~ '^/[A-Za-z0-9/_?=&.%-]*$'),created_at timestamptz default now(),unique(user_id,dedupe_key));
 create table public.ops_schedules(kind text primary key,every_minutes integer,offset_minutes integer,priority integer);
 create table public.course_drafts(id uuid primary key,slug text unique,archived_at timestamptz);
 create table public.course_draft_versions(id uuid primary key,course_id uuid references public.course_drafts,version integer,content jsonb,state text);
 create table public.workshops(id uuid primary key,title text,starts_at timestamptz,duration_minutes integer,state text,meeting_url text);
 create table public.workshop_participants(workshop_id uuid,user_id uuid,cancelled_at timestamptz,primary key(workshop_id,user_id));
 create function public.notify_email(p_dedupe text,p_template text,p_category text,p_user uuid,p_email text,p_sender text,p_subject text,p_body text) returns uuid language plpgsql set search_path='' as $f$
 declare o uuid; begin insert into public.notification_outbox(dedupe_key,template,category,recipient_user_id,recipient_email,sender,subject,body_text,state)
  values(p_dedupe,p_template,p_category,p_user,lower(p_email),p_sender,p_subject,p_body,'queued') on conflict(dedupe_key) do nothing returning id into o; return o; end $f$;
 create function public.notify_in_app(p_user uuid,p_dedupe text,p_category text,p_title text,p_href text) returns uuid language plpgsql set search_path='' as $f$
 declare n uuid; begin if exists(select 1 from public.notice_preferences x where x.user_id=p_user and p_category=any(x.disabled_types)) then return null; end if;
  insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href) values(p_user,p_dedupe,p_category,p_title,p_href) on conflict(user_id,dedupe_key) do nothing returning id into n; return n; end $f$;
 create function codezero_private.can_manage_training(p_org uuid,p_actor uuid) returns boolean language sql stable set search_path='' as $f$
  select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and p.status='active' and m.role in('owner','admin','manager','supervisor')) $f$;
 grant select on all tables in schema public,codezero_private to service_role;
 grant select on public.organization_memberships to authenticated;
 grant insert,update,delete on all tables in schema public to service_role;`);
 for(const f of ['20261025100000_workshop_reminders.sql','20261025110000_published_course_reads.sql','20261025120000_course_assignments.sql'])await db.exec(migration(f));
 const content=JSON.stringify({title:'Curso de prueba',summary:'x'.repeat(20),audience:'Todos',modules:[{title:'M1',lessons:[{title:'L1',body:'b'.repeat(20),minutes:5},{title:'L2',body:'b'.repeat(20),minutes:5}]}]});
 await db.exec(`insert into auth.users values('${OWNER}','owner@x.mx',now()),('${MANAGER}','m@x.mx',now()),('${LEARNER}','l@x.mx',now()),('${OTHER}','o@x.mx',null),('${OUTSIDER}','z@x.mx',now());
 insert into public.profiles(id) values('${OWNER}'),('${MANAGER}'),('${LEARNER}'),('${OTHER}'),('${OUTSIDER}');
 insert into public.organizations(id) values('${ORG}'),('${ORG2}');
 insert into public.organization_memberships values('${ORG}','${OWNER}','owner',true),('${ORG}','${MANAGER}','manager',true),('${ORG}','${LEARNER}','learner',true),('${ORG}','${OTHER}','learner',true),('${ORG2}','${OUTSIDER}','learner',true);
 insert into codezero_private.organization_access values('${ORG}','${MANAGER}','${LEARNER}',true),('${ORG}','${MANAGER}','${OTHER}',false);
 insert into public.organization_teams values('${TEAM}','${ORG}','Soporte');
 insert into public.organization_team_members values('${ORG}','${TEAM}','${LEARNER}');
 insert into public.course_drafts values('${COURSE}','curso-prueba',null),('${DRAFT_COURSE}','borrador',null);
 insert into public.course_draft_versions values('${VERSION}','${COURSE}',1,'${content}','published'),('${id(33)}','${DRAFT_COURSE}',1,'${content}','draft');
 insert into public.workshops values('${WS}','Taller de prueba',now()+interval '3 hours',60,'published','https://meet.example/secret'),('${id(41)}','Lejano',now()+interval '5 days',60,'published',null);
 insert into public.workshop_participants values('${WS}','${LEARNER}',null),('${WS}','${OTHER}',null),('${WS}','${MANAGER}',now()),('${id(41)}','${LEARNER}',null);`);
 const due=new Date(Date.now()+30*86400000).toISOString().slice(0,10);

 await check('workshop reminders: in-app for active registrations, email only to confirmed addresses, idempotent, no session link',async()=>{
  const first=await as('service_role',OWNER,()=>db.query(`select public.workshop_reminders('Garciloga <avisos@x.mx>','https://app.x.mx') n`));
  assert.equal(first.rows[0].n,2);
  const again=await as('service_role',OWNER,()=>db.query(`select public.workshop_reminders('Garciloga <avisos@x.mx>','https://app.x.mx') n`));
  assert.equal(again.rows[0].n,0);
  const inbox=await db.query(`select user_id,category,href from public.user_inbox_notifications where category='workshop' order by user_id`);
  assert.deepEqual(inbox.rows.map(r=>r.user_id),[LEARNER,OTHER]);assert.equal(inbox.rows[0].href,'/workshops');
  const mail=await db.query(`select recipient_user_id,body_text from public.notification_outbox where category='workshop'`);
  assert.deepEqual(mail.rows.map(r=>r.recipient_user_id),[LEARNER]);
  assert.ok(!mail.rows[0].body_text.includes('meet.example'));assert.match(mail.rows[0].body_text,/https:\/\/app\.x\.mx\/workshops#w-/);
 });
 await check('workshop category and operations can be disabled in preferences',async()=>{
  await db.exec(`insert into public.notice_preferences values('${OWNER}',array['workshop','operations'])`);
 });
 await check('lesson reads: only through the server function and only for existing lessons of published versions',async()=>{
  await rejected(()=>as('authenticated',LEARNER,()=>db.query(`insert into public.course_lesson_reads(user_id,version_id,module_index,lesson_index) values('${LEARNER}','${VERSION}',0,0)`)));
  await as('service_role',OWNER,()=>db.query(`select public.mark_course_lesson_read('${LEARNER}','${VERSION}',0,1)`));
  await as('service_role',OWNER,()=>db.query(`select public.mark_course_lesson_read('${LEARNER}','${VERSION}',0,1)`));
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.mark_course_lesson_read('${LEARNER}','${VERSION}',0,9)`)),'LESSON_NOT_FOUND');
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.mark_course_lesson_read('${LEARNER}','${id(33)}',0,0)`)),'COURSE_UNAVAILABLE');
  assert.equal((await as('authenticated',LEARNER,()=>db.query(`select * from public.course_lesson_reads`))).rows.length,1);
  assert.equal((await as('authenticated',OTHER,()=>db.query(`select * from public.course_lesson_reads`))).rows.length,0);
 });
 await check('course assignments: managers assign only people they can manage, team members included, idempotent',async()=>{
  const n=await as('service_role',OWNER,()=>db.query(`select public.assign_published_course('${ORG}','${MANAGER}','${COURSE}',array[]::uuid[],'${TEAM}','diagnosis','focused','${due}') n`));
  assert.equal(n.rows[0].n,1);
  await as('service_role',OWNER,()=>db.query(`select public.assign_published_course('${ORG}','${MANAGER}','${COURSE}',array['${LEARNER}']::uuid[],null,'data','base','${due}')`));
  const rows=await db.query(`select user_id,competency from public.organization_course_assignments where revoked_at is null`);
  assert.equal(rows.rows.length,1);assert.equal(rows.rows[0].competency,'data');
  const notice=await db.query(`select href from public.user_inbox_notifications where user_id='${LEARNER}' and category='assignment'`);
  assert.deepEqual(notice.rows.map(r=>r.href),['/courses/curso-prueba']);
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.assign_published_course('${ORG}','${MANAGER}','${COURSE}',array['${OTHER}']::uuid[],null,'data','base','${due}')`)),'FORBIDDEN_TARGET');
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.assign_published_course('${ORG}','${LEARNER}','${COURSE}',array['${OTHER}']::uuid[],null,'data','base','${due}')`)),'FORBIDDEN');
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.assign_published_course('${ORG}','${MANAGER}','${DRAFT_COURSE}',array['${LEARNER}']::uuid[],null,'data','base','${due}')`)),'COURSE_UNAVAILABLE');
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.assign_published_course('${ORG}','${MANAGER}','${COURSE}',array['${LEARNER}']::uuid[],null,'data','base','2020-01-01')`)),'INVALID_DUE');
  await rejected(()=>as('authenticated',MANAGER,()=>db.query(`select public.assign_published_course('${ORG}','${MANAGER}','${COURSE}',array['${LEARNER}']::uuid[],null,'data','base','${due}')`)));
 });
 await check('course assignments: learners read only their own rows; revoking keeps history',async()=>{
  assert.equal((await as('authenticated',LEARNER,()=>db.query(`select * from public.organization_course_assignments`))).rows.length,1);
  assert.equal((await as('authenticated',OTHER,()=>db.query(`select * from public.organization_course_assignments`))).rows.length,0);
  const a=(await db.query(`select id from public.organization_course_assignments`)).rows[0].id;
  await as('service_role',OWNER,()=>db.query(`select public.revoke_course_assignment('${ORG}','${MANAGER}','${a}')`));
  await rejected(()=>as('service_role',OWNER,()=>db.query(`select public.revoke_course_assignment('${ORG}','${MANAGER}','${a}')`)),'NOT_FOUND');
  assert.equal((await db.query(`select count(*)::int n from public.organization_course_assignments`)).rows[0].n,1);
 });
 console.log(`academy assignments DB check: ${checks} checks passed`);
}finally{await db.close();}
