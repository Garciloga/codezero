import {P, uid} from './employee-modules-db.mjs';
export const COURSE = uid(300), OTHER = uid(301), DRAFT = uid(302), VERSION = uid(310);
export const CO = uid(400), CO_DRAFT = uid(401), CO_B = uid(402);
const lessons = JSON.stringify({title: 'Curso', summary: 'x'.repeat(30), lessons: Array.from({length: 3}, (_, i) => ({title: 'Lección ' + i, body: 'y'.repeat(30), minutes: 5}))});
/** Tablas previas que las migraciones de cursos dan por hechas, más un curso publicado y dos de empresa. */
export const COURSE_BASE = `
create table public.profiles(id uuid primary key references auth.users(id), status text not null default 'active');
insert into public.profiles(id) select id from auth.users;
create table public.course_drafts(id uuid primary key, slug text, archived_at timestamptz);
create table public.course_draft_versions(id uuid primary key, course_id uuid references public.course_drafts(id), version int, state text, content jsonb);
create table public.organization_teams(id uuid primary key, organization_id uuid, name text, unique(organization_id, id));
create table public.organization_team_members(organization_id uuid, team_id uuid, user_id uuid);
create table public.organization_audit_log(id uuid primary key default gen_random_uuid(), organization_id uuid, actor_id uuid, target_id uuid, action text, metadata jsonb, created_at timestamptz default now());
create table codezero_private.organization_access(organization_id uuid, viewer_id uuid, target_id uuid, can_manage boolean);
grant all on all tables in schema codezero_private to service_role;
insert into codezero_private.organization_access values ('${P.orgA}','${P.lead}','${P.ana}',true),('${P.orgA}','${P.lead}','${P.beto}',true);
create function codezero_private.can_manage_training(p_org uuid, p_actor uuid) returns boolean language sql stable as $f$
 select exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in('owner','admin','manager','supervisor')) $f$;
grant execute on function codezero_private.can_manage_training(uuid,uuid) to service_role;
insert into public.course_drafts(id, slug) values ('${COURSE}','curso-uno'),('${OTHER}','curso-dos'),('${DRAFT}','curso-borrador');
insert into public.course_draft_versions values ('${VERSION}','${COURSE}',1,'published','{"modules":[{"lessons":[{},{}]}]}'),('${uid(311)}','${OTHER}',1,'published','{}'),('${uid(312)}','${DRAFT}',1,'draft','{}');
`;
export const COURSE_MIGRATIONS = ['20261025110000_published_course_reads.sql', '20261025120000_course_assignments.sql', '20261101230000_company_course_publishing.sql', '20261226101000_course_enrollments.sql'];
export const COMPANY_SEED = `insert into public.company_authored_courses(id,organization_id,created_by,content,status) values
 ('${CO}','${P.orgA}','${P.lead}','${lessons}','published'),('${CO_DRAFT}','${P.orgA}','${P.lead}','${lessons}','draft'),('${CO_B}','${P.orgB}','${P.ownerB}','${lessons}','published');`;
export const assign = (user, course = COURSE, org = P.orgA) => `insert into public.organization_course_assignments(organization_id,user_id,course_id,competency,emphasis,due_at,assigned_by) values('${org}','${user}','${course}','data','base',now()+interval '9 days','${P.lead}');`;
export const assignCompany = (user, by = P.lead) => `select public.company_course_assign('${P.orgA}','${by}','${CO}',array['${user}']::uuid[],null,(now()+interval '5 days')::date);`;
