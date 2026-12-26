-- Producción · cursos de práctica en borrador (19 cursos), acceso por empresa, entrega y revisión humana.
-- Aplicar el día del despliegue, después de QA. Aditiva sobre producción: crea tablas y funciones nuevas
-- (las instrucciones drop solo afectan a objetos creados en este mismo archivo). La app solo la usa con
-- GARCILOGA_DRAFT_COURSES_PRODUCTION=1. Fuente: supabase/sandbox/migrations/20261011110000, 20261024120000,
-- 20261024130000 y 20261024140000, verificadas en garciloga-qa (17/17).

-- ===== 20261011110000_course_assignment_drafts =====
-- DRAFT ONLY: do not run on production until academic entitlements, team permissions and QA approved.
-- When tested: apply only to isolated Supabase sandbox, never use live billing.
alter table public.organization_team_grants add column if not exists can_assign_courses boolean not null default false;
-- Viewing a team does not grant the distinct permission to assign a learning course.
create table if not exists public.organization_course_assignment_drafts(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 user_id uuid not null,
 team_id uuid,
 course_key text not null check(course_key in ('grc_advanced','red_flags','cross_sell','upsell','retention','onboarding_30_60_90','ai_at_work','professional_languages','candidate_assessment','metrics_lab','employability','manager_toolkit')),
 competency text not null check(competency in ('communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration')),
 emphasis text not null check(emphasis in ('base','focused','intensive')),
 due_at date not null,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 status text not null default 'draft' check(status in ('draft','revoked')),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 foreign key(organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade,
 unique(organization_id,user_id,course_key,competency)
);
create index if not exists assignment_drafts_person_idx on public.organization_course_assignment_drafts(organization_id,user_id,due_at);
alter table public.organization_course_assignment_drafts enable row level security;
revoke all on public.organization_course_assignment_drafts from anon,authenticated,public;
grant select on public.organization_course_assignment_drafts to authenticated;
create policy assignment_drafts_self_read on public.organization_course_assignment_drafts for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m where m.organization_id=organization_course_assignment_drafts.organization_id and m.user_id=(select auth.uid()) and m.active));
create or replace function public.assign_draft_learning_route(
 p_org uuid,p_actor uuid,p_user uuid,p_team uuid,p_course text,p_competency text,p_emphasis text,p_due date
) returns integer
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor_role text;count_saved int=0;
begin
 if p_actor is null or p_org is null or p_due<=current_date or p_due>current_date+365
  or p_course not in ('grc_advanced','red_flags','cross_sell','upsell','retention','onboarding_30_60_90','ai_at_work','professional_languages','candidate_assessment','metrics_lab','employability','manager_toolkit')
  or p_competency not in ('communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration')
  or p_emphasis not in ('base','focused','intensive') then raise exception 'INVALID_ASSIGNMENT';end if;
 select m.role into actor_role from public.organization_memberships m
 join public.profiles p on p.id=m.user_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active';
 if actor_role is null or actor_role not in ('owner','admin','manager','supervisor') then raise exception 'NOT_AUTHORIZED';end if;
 if p_team is not null and not exists(select 1 from public.organization_teams t where t.id=p_team and t.organization_id=p_org) then raise exception 'UNKNOWN_TEAM';end if;
 -- Team-wide assignment is only allowed for members of a team whose manager has explicit visibility.
 if p_user is null and p_team is null then raise exception 'TARGET_REQUIRED';end if;
 with authorized_targets as (
  select m.user_id from public.organization_memberships m
  join public.profiles p on p.id=m.user_id and p.status='active'
  where m.organization_id=p_org and m.active
   and (p_user is null or m.user_id=p_user)
   and (p_team is null or exists(select 1 from public.organization_team_members tm where tm.organization_id=p_org and tm.team_id=p_team and tm.user_id=m.user_id))
   and (
    actor_role in ('owner','admin')
    or m.reports_to=p_actor
    or exists(
     select 1 from public.organization_team_members tm
     join public.organization_team_grants g on g.organization_id=tm.organization_id and g.team_id=tm.team_id
     where tm.organization_id=p_org and tm.user_id=m.user_id and g.user_id=p_actor and g.can_assign_courses
      and (p_team is null or tm.team_id=p_team)
    )
   )
 ),
 written as (
  insert into public.organization_course_assignment_drafts(organization_id,user_id,team_id,course_key,competency,emphasis,due_at,created_by)
  select p_org,at.user_id,p_team,p_course,p_competency,p_emphasis,p_due,p_actor from authorized_targets at
  on conflict (organization_id,user_id,course_key,competency)
  do update set emphasis=excluded.emphasis,team_id=excluded.team_id,due_at=excluded.due_at,updated_at=now(),created_by=excluded.created_by,status='draft'
  returning 1
 )
 select count(*) into count_saved from written;
 if count_saved=0 then raise exception 'NO_AUTHORIZED_TARGETS';end if;
 if count_saved>200 then raise exception 'MAX_TEAM_ASSIGNMENTS_EXCEEDED';end if;
 return count_saved;
end$$;
revoke all on function public.assign_draft_learning_route(uuid,uuid,uuid,uuid,text,text,text,date) from public,anon,authenticated;
grant execute on function public.assign_draft_learning_route(uuid,uuid,uuid,uuid,text,text,text,date) to service_role;



-- Stage-1 authenticated workflow for educational *draft decisions*, isolated in sandbox.
-- This is NOT published learning progress: it writes neither lesson_progress nor
-- learning_assignments, evidence_history, certificates, quotas, grades or billing.
-- The source academy still needs five exercises per unit and final human project review.
alter table public.organization_course_assignment_drafts
 add constraint assignment_draft_identity_unique unique(id,organization_id,user_id);

create table public.organization_course_decision_drafts(
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null,
 organization_id uuid not null,
 user_id uuid not null,
 level_number int not null check(level_number between 1 and 15),
 unit_number int not null check(unit_number between 1 and 6),
 phase_number int not null check(phase_number between 1 and 3),
 option_key text not null check(option_key in ('a','b','c')),
 reasoning text not null check(char_length(reasoning) between 220 and 6000),
 evidence_reference text not null check(char_length(evidence_reference) between 8 and 300),
 revision int not null default 1 check(revision>=1),
 status text not null default 'submitted' check(status in ('submitted','approved','needs_changes')),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 unique(assignment_id,level_number,unit_number,phase_number),
 foreign key(assignment_id,organization_id,user_id)
  references public.organization_course_assignment_drafts(id,organization_id,user_id) on delete cascade
);
create index draft_decisions_employee_idx on public.organization_course_decision_drafts(organization_id,user_id,assignment_id);
alter table public.organization_course_decision_drafts enable row level security;
revoke all on public.organization_course_decision_drafts from public,anon,authenticated;
grant select on public.organization_course_decision_drafts to authenticated;
create policy draft_decisions_learner_read on public.organization_course_decision_drafts
 for select to authenticated using (
  user_id=(select auth.uid())
  and exists(select 1 from public.organization_memberships m
   join public.profiles p on p.id=m.user_id and p.status='active'
   where m.organization_id=organization_course_decision_drafts.organization_id
    and m.user_id=(select auth.uid()) and m.active)
);

create table public.organization_course_decision_reviews_drafts(
 id uuid primary key default gen_random_uuid(),
 decision_id uuid not null references public.organization_course_decision_drafts(id) on delete cascade,
 decision_revision int not null check(decision_revision>=1),
 reviewer_id uuid not null references public.profiles(id),
 score_accuracy int not null check(score_accuracy between 0 and 4),
 score_analysis int not null check(score_analysis between 0 and 4),
 score_decisions int not null check(score_decisions between 0 and 4),
 score_privacy int not null check(score_privacy between 0 and 4),
 score_evidence int not null check(score_evidence between 0 and 4),
 score_100 int not null check(score_100 between 0 and 100),
 critical_error boolean not null,
 feedback text not null check(char_length(feedback) between 40 and 3000),
 decision_status text not null check(decision_status in ('approved','needs_changes')),
 reviewed_at timestamptz not null default now(),
 unique(decision_id,decision_revision)
);
create index draft_reviews_decision_idx on public.organization_course_decision_reviews_drafts(decision_id,reviewed_at);
alter table public.organization_course_decision_reviews_drafts enable row level security;
revoke all on public.organization_course_decision_reviews_drafts from public,anon,authenticated;
grant select on public.organization_course_decision_reviews_drafts to authenticated;
create policy draft_reviews_learner_read on public.organization_course_decision_reviews_drafts
 for select to authenticated using (
  exists (select 1 from public.organization_course_decision_drafts d
   join public.organization_memberships m on m.organization_id=d.organization_id and m.user_id=d.user_id and m.active
   join public.profiles p on p.id=m.user_id and p.status='active'
   where d.id=organization_course_decision_reviews_drafts.decision_id
    and d.user_id=(select auth.uid()))
);

-- Actor ID is supplied only by an authenticated server route using service_role.
-- PostgreSQL rejects unauthenticated direct RPC and direct DML with RLS+GRANT.
create or replace function public.submit_draft_course_decision(
 p_actor uuid,p_assignment uuid,p_level int,p_unit int,p_phase int,
 p_option text,p_reasoning text,p_evidence_reference text
) returns uuid language plpgsql security definer
 set search_path=pg_catalog,public,pg_temp as $$
declare a record;current_status text;decision_id uuid;latest_revision int;
begin
 if p_actor is null or p_assignment is null
    or p_level is null or p_level not between 1 and 15
    or p_unit is null or p_unit not between 1 and 6
    or p_phase is null or p_phase not between 1 and 3
    or p_option is null or p_option not in ('a','b','c')
    or p_reasoning is null or char_length(p_reasoning) not between 220 and 6000
    or p_evidence_reference is null or char_length(p_evidence_reference) not between 8 and 300
 then raise exception 'INVALID_DECISION';end if;
 select c.* into a from public.organization_course_assignment_drafts c
  join public.organization_memberships m on m.organization_id=c.organization_id and m.user_id=c.user_id and m.active
  join public.profiles p on p.id=m.user_id and p.status='active'
  where c.id=p_assignment and c.user_id=p_actor and c.status='draft' for update of c;
 if not found then raise exception 'ASSIGNMENT_UNAVAILABLE';end if;
 if p_phase>1 and not exists(select 1 from public.organization_course_decision_drafts d
  where d.assignment_id=p_assignment and d.level_number=p_level and d.unit_number=p_unit
   and d.phase_number=p_phase-1 and d.status='approved') then raise exception 'PREVIOUS_PHASE_REQUIRED';end if;
 if p_phase=1 and p_unit>1 and not exists(select 1 from public.organization_course_decision_drafts d
  where d.assignment_id=p_assignment and d.level_number=p_level and d.unit_number=p_unit-1
   and d.phase_number=3 and d.status='approved') then raise exception 'PREVIOUS_UNIT_REQUIRED';end if;
 if p_phase=1 and p_unit=1 and p_level>1 and not exists(select 1 from public.organization_course_decision_drafts d
  where d.assignment_id=p_assignment and d.level_number=p_level-1 and d.unit_number=6
   and d.phase_number=3 and d.status='approved') then raise exception 'PREVIOUS_LEVEL_REQUIRED';end if;
 select d.id,d.status,d.revision into decision_id,current_status,latest_revision
 from public.organization_course_decision_drafts d
 where d.assignment_id=p_assignment and d.level_number=p_level and d.unit_number=p_unit and d.phase_number=p_phase
 for update;
 if found then
   if current_status<>'needs_changes' then raise exception 'DECISION_ALREADY_SUBMITTED';end if;
   update public.organization_course_decision_drafts
    set option_key=p_option,reasoning=p_reasoning,evidence_reference=p_evidence_reference,
        revision=latest_revision+1,status='submitted',submitted_at=now(),reviewed_at=null
    where id=decision_id;
 else
   insert into public.organization_course_decision_drafts
     (assignment_id,organization_id,user_id,level_number,unit_number,phase_number,option_key,reasoning,evidence_reference)
   values(p_assignment,a.organization_id,p_actor,p_level,p_unit,p_phase,p_option,p_reasoning,p_evidence_reference)
   returning id into decision_id;
 end if;
 return decision_id;
end$$;
revoke all on function public.submit_draft_course_decision(uuid,uuid,int,int,int,text,text,text)
 from public,anon,authenticated;
grant execute on function public.submit_draft_course_decision(uuid,uuid,int,int,int,text,text,text) to service_role;

create or replace function public.review_draft_course_decision(
 p_actor uuid,p_decision uuid,p_accuracy int,p_analysis int,p_decisions int,
 p_privacy int,p_evidence int,p_critical_error boolean,p_feedback text
) returns text language plpgsql security definer
 set search_path=pg_catalog,public,pg_temp as $$
declare d record;reviewer_role text;score int;minimum int;result text;
begin
 if p_actor is null or p_decision is null or p_critical_error is null
  or p_feedback is null or char_length(p_feedback) not between 40 and 3000
  or p_accuracy is null or p_accuracy not between 0 and 4
  or p_analysis is null or p_analysis not between 0 and 4
  or p_decisions is null or p_decisions not between 0 and 4
  or p_privacy is null or p_privacy not between 0 and 4
  or p_evidence is null or p_evidence not between 0 and 4
 then raise exception 'INVALID_REVIEW';end if;
 select dc.*,a.status as assignment_status into d
  from public.organization_course_decision_drafts dc
  join public.organization_course_assignment_drafts a on a.id=dc.assignment_id
  where dc.id=p_decision for update of dc;
 if not found or d.status<>'submitted' or d.assignment_status<>'draft'
 then raise exception 'DECISION_UNAVAILABLE';end if;
 if d.user_id=p_actor then raise exception 'INDEPENDENT_REVIEW_REQUIRED';end if;
 select m.role into reviewer_role from public.organization_memberships m
  join public.profiles p on p.id=m.user_id and p.status='active'
  where m.organization_id=d.organization_id and m.user_id=p_actor and m.active;
 if reviewer_role is null or reviewer_role not in ('owner','admin','manager','supervisor')
 then raise exception 'REVIEW_NOT_AUTHORIZED';end if;
 -- Reviewing is deliberately narrower than course assignment or mere can_view grant.
 if reviewer_role not in ('owner','admin') and not exists(
   select 1 from public.organization_memberships m
    where m.organization_id=d.organization_id and m.user_id=d.user_id and m.active
      and m.reports_to=p_actor
 ) then raise exception 'REVIEW_SCOPE_DENIED';end if;
 score=(p_accuracy+p_analysis+p_decisions+p_privacy+p_evidence)*5;
 minimum=case when d.level_number>=12 then 90 when d.level_number>=8 then 88
   when d.level_number>=4 then 84 else 80 end;
 result=case when not p_critical_error and score>=minimum
   and least(p_accuracy,p_analysis,p_decisions,p_privacy,p_evidence)>=3
   then 'approved' else 'needs_changes' end;
 insert into public.organization_course_decision_reviews_drafts
  (decision_id,decision_revision,reviewer_id,score_accuracy,score_analysis,score_decisions,score_privacy,
   score_evidence,score_100,critical_error,feedback,decision_status)
 values(p_decision,d.revision,p_actor,p_accuracy,p_analysis,p_decisions,p_privacy,p_evidence,
   score,p_critical_error,p_feedback,result);
 update public.organization_course_decision_drafts set status=result,reviewed_at=now() where id=p_decision;
 return result;
end$$;
revoke all on function public.review_draft_course_decision(uuid,uuid,int,int,int,int,int,boolean,text)
 from public,anon,authenticated;
grant execute on function public.review_draft_course_decision(uuid,uuid,int,int,int,int,int,boolean,text) to service_role;

-- ===== 20261024120000_draft_course_content_import =====
-- SANDBOX ONLY · zona de abordaje. Do not apply to production until the owner asks for deployment.
-- Versioned import of the 19 draft practice packs. Learners read nothing until a version is published;
-- instructor keys live in a separate table that only service_role can read.
create table if not exists public.draft_course_versions(
 course_key text not null check(course_key ~ '^[a-z0-9_]{3,40}$'),
 version text not null check(length(version) between 3 and 60),
 title text not null,
 content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'),
 unit_count integer not null check(unit_count>0),
 locale_states jsonb not null,
 academic_review text not null default 'pending' check(academic_review in ('pending','approved_by_owner')),
 academic_review_note text,
 academic_reviewed_at timestamptz,
 published boolean not null default false,
 imported_at timestamptz not null default now(),
 primary key(course_key,version),
 check(not published or academic_review='approved_by_owner')
);
create table if not exists public.draft_course_units(
 course_key text not null,
 version text not null,
 unit_id text not null check(unit_id ~ '^[a-z0-9_-]{3,80}$'),
 level_number integer not null check(level_number between 1 and 15),
 position integer not null check(position between 1 and 9),
 title text not null,
 reading jsonb not null,
 practices jsonb not null check(jsonb_typeof(practices)='array' and jsonb_array_length(practices)=5),
 primary key(course_key,version,unit_id),
 unique(course_key,version,level_number,position),
 foreign key(course_key,version) references public.draft_course_versions(course_key,version) on delete cascade
);
create table if not exists public.draft_course_unit_keys(
 course_key text not null,
 version text not null,
 unit_id text not null,
 instructor jsonb not null,
 practice_dataset jsonb not null,
 primary key(course_key,version,unit_id),
 foreign key(course_key,version,unit_id) references public.draft_course_units(course_key,version,unit_id) on delete cascade
);
alter table public.draft_course_versions enable row level security;
alter table public.draft_course_units enable row level security;
alter table public.draft_course_unit_keys enable row level security;
revoke all on public.draft_course_versions,public.draft_course_units,public.draft_course_unit_keys from anon,authenticated,public;
grant select on public.draft_course_versions,public.draft_course_units to authenticated;
create policy draft_course_versions_published_read on public.draft_course_versions for select to authenticated using(published);
create policy draft_course_units_published_read on public.draft_course_units for select to authenticated
 using(exists(select 1 from public.draft_course_versions v where v.course_key=draft_course_units.course_key and v.version=draft_course_units.version and v.published));
-- No policy on draft_course_unit_keys: authenticated users can never read answer keys.

-- Idempotent import: same hash is a no-op; a different hash under an existing version is refused.
create or replace function public.import_draft_course_version(p_course jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare k text=p_course->>'course_key';v text=p_course->>'version';h text=p_course->>'content_hash';existing text;u jsonb;
begin
 select content_hash into existing from public.draft_course_versions where course_key=k and version=v;
 if existing=h then return 'unchanged';end if;
 if existing is not null then raise exception 'VERSION_CONTENT_CHANGED';end if;
 if jsonb_array_length(p_course->'units')<>(p_course->>'unit_count')::int then raise exception 'UNIT_COUNT_MISMATCH';end if;
 insert into public.draft_course_versions(course_key,version,title,content_hash,unit_count,locale_states)
 values(k,v,p_course->>'title',h,(p_course->>'unit_count')::int,p_course->'locale_states');
 for u in select * from jsonb_array_elements(p_course->'units') loop
  insert into public.draft_course_units(course_key,version,unit_id,level_number,position,title,reading,practices)
  values(k,v,u->>'unit_id',(u->>'level_number')::int,(u->>'position')::int,u->>'title',u->'reading',u->'practices');
  insert into public.draft_course_unit_keys(course_key,version,unit_id,instructor,practice_dataset)
  values(k,v,u->>'unit_id',u->'instructor',u->'practice_dataset');
 end loop;
 return 'imported';
end $$;
-- Records the owner's academic approval; publication stays a separate, explicit step.
create or replace function public.approve_draft_course_version(p_course text,p_version text,p_note text) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update public.draft_course_versions set academic_review='approved_by_owner',academic_review_note=p_note,academic_reviewed_at=now()
 where course_key=p_course and version=p_version;
 if not found then raise exception 'UNKNOWN_VERSION';end if;
end $$;
-- Rollback removes one unpublished version and its units and keys; published versions are kept.
create or replace function public.rollback_draft_course_version(p_course text,p_version text) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 delete from public.draft_course_versions where course_key=p_course and version=p_version and not published;
 if not found then raise exception 'NOT_ROLLBACKABLE';end if;
end $$;
revoke all on function public.import_draft_course_version(jsonb),public.approve_draft_course_version(text,text,text),public.rollback_draft_course_version(text,text) from public,anon,authenticated;
grant execute on function public.import_draft_course_version(jsonb),public.approve_draft_course_version(text,text,text),public.rollback_draft_course_version(text,text) to service_role;

-- ===== 20261024130000_draft_course_practice_flow =====
-- SANDBOX ONLY · zona de abordaje. Do not apply to production until the owner asks for deployment.
-- Requires 20261011110000_course_assignment_drafts.sql and 20261024120000_draft_course_content_import.sql.
-- Learners submit the five written practices of each unit; an independent authorized reviewer
-- approves the unit. Writes no lesson_progress, certificates, grades or billing.

-- 1. Course assignments accept the seven new courses.
alter table public.organization_course_assignment_drafts drop constraint if exists organization_course_assignment_drafts_course_key_check;
alter table public.organization_course_assignment_drafts add constraint organization_course_assignment_drafts_course_key_check
 check(course_key in ('grc_advanced','red_flags','cross_sell','upsell','retention','onboarding_30_60_90','ai_at_work','professional_languages','candidate_assessment','metrics_lab','employability','manager_toolkit','qbr_executive','forecast_pipeline','discovery_objections','difficult_conversations','incident_crisis','professional_writing','industry_cases'));
create or replace function public.assign_draft_learning_route(
 p_org uuid,p_actor uuid,p_user uuid,p_team uuid,p_course text,p_competency text,p_emphasis text,p_due date
) returns integer
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor_role text;count_saved int=0;
begin
 if p_actor is null or p_org is null or p_due<=current_date or p_due>current_date+365
  or p_course not in ('grc_advanced','red_flags','cross_sell','upsell','retention','onboarding_30_60_90','ai_at_work','professional_languages','candidate_assessment','metrics_lab','employability','manager_toolkit','qbr_executive','forecast_pipeline','discovery_objections','difficult_conversations','incident_crisis','professional_writing','industry_cases')
  or p_competency not in ('communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration')
  or p_emphasis not in ('base','focused','intensive') then raise exception 'INVALID_ASSIGNMENT';end if;
 select m.role into actor_role from public.organization_memberships m
 join public.profiles p on p.id=m.user_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active';
 if actor_role is null or actor_role not in ('owner','admin','manager','supervisor') then raise exception 'NOT_AUTHORIZED';end if;
 if p_team is not null and not exists(select 1 from public.organization_teams t where t.id=p_team and t.organization_id=p_org) then raise exception 'UNKNOWN_TEAM';end if;
 -- Team-wide assignment is only allowed for members of a team whose manager has explicit visibility.
 if p_user is null and p_team is null then raise exception 'TARGET_REQUIRED';end if;
 with authorized_targets as (
  select m.user_id from public.organization_memberships m
  join public.profiles p on p.id=m.user_id and p.status='active'
  where m.organization_id=p_org and m.active
   and (p_user is null or m.user_id=p_user)
   and (p_team is null or exists(select 1 from public.organization_team_members tm where tm.organization_id=p_org and tm.team_id=p_team and tm.user_id=m.user_id))
   and (
    actor_role in ('owner','admin')
    or m.reports_to=p_actor
    or exists(
     select 1 from public.organization_team_members tm
     join public.organization_team_grants g on g.organization_id=tm.organization_id and g.team_id=tm.team_id
     where tm.organization_id=p_org and tm.user_id=m.user_id and g.user_id=p_actor and g.can_assign_courses
      and (p_team is null or tm.team_id=p_team)
    )
   )
 ),
 written as (
  insert into public.organization_course_assignment_drafts(organization_id,user_id,team_id,course_key,competency,emphasis,due_at,created_by)
  select p_org,at.user_id,p_team,p_course,p_competency,p_emphasis,p_due,p_actor from authorized_targets at
  on conflict (organization_id,user_id,course_key,competency)
  do update set emphasis=excluded.emphasis,team_id=excluded.team_id,due_at=excluded.due_at,updated_at=now(),created_by=excluded.created_by,status='draft'
  returning 1
 )
 select count(*) into count_saved from written;
 if count_saved=0 then raise exception 'NO_AUTHORIZED_TARGETS';end if;
 if count_saved>200 then raise exception 'MAX_TEAM_ASSIGNMENTS_EXCEEDED';end if;
 return count_saved;
end$$;
revoke all on function public.assign_draft_learning_route(uuid,uuid,uuid,uuid,text,text,text,date) from public,anon,authenticated;
grant execute on function public.assign_draft_learning_route(uuid,uuid,uuid,uuid,text,text,text,date) to service_role;

-- 2. Published content is readable only by learners with an active assignment in an active membership.
drop policy if exists draft_course_versions_published_read on public.draft_course_versions;
drop policy if exists draft_course_units_published_read on public.draft_course_units;
create policy draft_course_versions_assigned_read on public.draft_course_versions for select to authenticated
 using(published and exists(select 1 from public.organization_course_assignment_drafts a
  join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.user_id and m.active
  where a.user_id=(select auth.uid()) and a.status='draft' and a.course_key=draft_course_versions.course_key));
create policy draft_course_units_assigned_read on public.draft_course_units for select to authenticated
 using(exists(select 1 from public.draft_course_versions v
  join public.organization_course_assignment_drafts a on a.course_key=v.course_key and a.status='draft' and a.user_id=(select auth.uid())
  join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.user_id and m.active
  where v.course_key=draft_course_units.course_key and v.version=draft_course_units.version and v.published));

-- 3. Written practice submissions, one row per practice.
create table if not exists public.organization_course_practice_drafts(
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null,
 organization_id uuid not null,
 user_id uuid not null,
 course_key text not null,
 version text not null,
 unit_id text not null,
 practice_id text not null check(practice_id ~ '^[a-z0-9_-]{3,90}$'),
 answer text not null check(char_length(answer) between 400 and 12000),
 evidence_reference text not null check(char_length(evidence_reference) between 8 and 300),
 revision int not null default 1 check(revision>=1),
 status text not null default 'submitted' check(status in ('submitted','approved','needs_changes')),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 unique(assignment_id,practice_id),
 foreign key(assignment_id,organization_id,user_id) references public.organization_course_assignment_drafts(id,organization_id,user_id) on delete cascade,
 foreign key(course_key,version,unit_id) references public.draft_course_units(course_key,version,unit_id)
);
create index if not exists draft_practices_unit_idx on public.organization_course_practice_drafts(assignment_id,unit_id,status);
create index if not exists draft_practices_person_idx on public.organization_course_practice_drafts(organization_id,user_id,status);
alter table public.organization_course_practice_drafts enable row level security;
revoke all on public.organization_course_practice_drafts from public,anon,authenticated;
grant select on public.organization_course_practice_drafts to authenticated;
create policy draft_practices_learner_read on public.organization_course_practice_drafts for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
  where m.organization_id=organization_course_practice_drafts.organization_id and m.user_id=(select auth.uid()) and m.active));

-- 4. One independent review per unit attempt; all five practices are judged together.
create table if not exists public.organization_course_unit_reviews_drafts(
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references public.organization_course_assignment_drafts(id) on delete cascade,
 unit_id text not null,
 attempt int not null check(attempt>=1),
 reviewer_id uuid not null references public.profiles(id),
 score_accuracy int not null check(score_accuracy between 0 and 4),
 score_analysis int not null check(score_analysis between 0 and 4),
 score_calculation int not null check(score_calculation between 0 and 4),
 score_ethics int not null check(score_ethics between 0 and 4),
 score_deliverable int not null check(score_deliverable between 0 and 4),
 score_100 int not null check(score_100 between 0 and 100),
 minimum_100 int not null,
 critical_error boolean not null,
 feedback text not null check(char_length(feedback) between 40 and 3000),
 unit_status text not null check(unit_status in ('approved','needs_changes')),
 reviewed_at timestamptz not null default now(),
 unique(assignment_id,unit_id,attempt)
);
create index if not exists draft_unit_reviews_reviewer_idx on public.organization_course_unit_reviews_drafts(reviewer_id);
alter table public.organization_course_unit_reviews_drafts enable row level security;
revoke all on public.organization_course_unit_reviews_drafts from public,anon,authenticated;
grant select on public.organization_course_unit_reviews_drafts to authenticated;
create policy draft_unit_reviews_learner_read on public.organization_course_unit_reviews_drafts for select to authenticated
 using(exists(select 1 from public.organization_course_assignment_drafts a
  join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.user_id and m.active
  where a.id=organization_course_unit_reviews_drafts.assignment_id and a.user_id=(select auth.uid())));

-- Actor IDs come only from authenticated server routes using service_role.
create or replace function public.submit_draft_course_practice(
 p_actor uuid,p_assignment uuid,p_practice text,p_answer text,p_evidence_reference text
) returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare a record;v text;u record;spec jsonb;prev record;existing record;words int;saved uuid;
begin
 if p_actor is null or p_assignment is null or p_practice is null or p_practice !~ '^[a-z0-9_-]{3,90}$'
  or p_answer is null or char_length(p_answer) not between 400 and 12000
  or p_evidence_reference is null or char_length(p_evidence_reference) not between 8 and 300
 then raise exception 'INVALID_PRACTICE';end if;
 select c.* into a from public.organization_course_assignment_drafts c
  join public.organization_memberships m on m.organization_id=c.organization_id and m.user_id=c.user_id and m.active
  join public.profiles p on p.id=m.user_id and p.status='active'
  where c.id=p_assignment and c.user_id=p_actor and c.status='draft' for update of c;
 if not found then raise exception 'ASSIGNMENT_UNAVAILABLE';end if;
 select dv.version into v from public.draft_course_versions dv where dv.course_key=a.course_key and dv.published
  order by dv.imported_at desc limit 1;
 if v is null then raise exception 'COURSE_NOT_PUBLISHED';end if;
 select du.*,x.value as practice into u from public.draft_course_units du
  cross join lateral jsonb_array_elements(du.practices) x
  where du.course_key=a.course_key and du.version=v and x.value->>'id'=p_practice;
 if not found then raise exception 'UNKNOWN_PRACTICE';end if;
 spec=u.practice;
 words=coalesce(array_length(regexp_split_to_array(btrim(p_answer),'\s+'),1),0);
 if words<coalesce((spec->>'minWords')::int,180) then raise exception 'ANSWER_TOO_SHORT';end if;
 -- The previous unit, in level and position order, must be approved by a reviewer.
 select du.unit_id into prev from public.draft_course_units du
  where du.course_key=a.course_key and du.version=v
   and (du.level_number,du.position)<(u.level_number,u.position)
  order by du.level_number desc,du.position desc limit 1;
 if found and not exists(select 1 from public.organization_course_unit_reviews_drafts r
  where r.assignment_id=p_assignment and r.unit_id=prev.unit_id and r.unit_status='approved')
 then raise exception 'PREVIOUS_UNIT_REQUIRED';end if;
 select pd.id,pd.status,pd.revision into existing from public.organization_course_practice_drafts pd
  where pd.assignment_id=p_assignment and pd.practice_id=p_practice for update;
 if found then
  if existing.status<>'needs_changes' then raise exception 'PRACTICE_ALREADY_SUBMITTED';end if;
  update public.organization_course_practice_drafts set answer=p_answer,evidence_reference=p_evidence_reference,
   revision=existing.revision+1,status='submitted',submitted_at=now(),reviewed_at=null where id=existing.id;
  return existing.id;
 end if;
 insert into public.organization_course_practice_drafts(assignment_id,organization_id,user_id,course_key,version,unit_id,practice_id,answer,evidence_reference)
 values(p_assignment,a.organization_id,p_actor,a.course_key,v,u.unit_id,p_practice,p_answer,p_evidence_reference)
 returning id into saved;
 return saved;
end $$;
revoke all on function public.submit_draft_course_practice(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_draft_course_practice(uuid,uuid,text,text,text) to service_role;

create or replace function public.review_draft_course_unit(
 p_actor uuid,p_assignment uuid,p_unit text,p_accuracy int,p_analysis int,p_calculation int,
 p_ethics int,p_deliverable int,p_critical_error boolean,p_feedback text
) returns text language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare a record;reviewer_role text;lvl int;submitted int;score int;minimum int;result text;next_attempt int;
begin
 if p_actor is null or p_assignment is null or p_unit is null or p_critical_error is null
  or p_feedback is null or char_length(p_feedback) not between 40 and 3000
  or p_accuracy is null or p_accuracy not between 0 and 4 or p_analysis is null or p_analysis not between 0 and 4
  or p_calculation is null or p_calculation not between 0 and 4 or p_ethics is null or p_ethics not between 0 and 4
  or p_deliverable is null or p_deliverable not between 0 and 4
 then raise exception 'INVALID_REVIEW';end if;
 select c.* into a from public.organization_course_assignment_drafts c where c.id=p_assignment and c.status='draft' for update;
 if not found then raise exception 'ASSIGNMENT_UNAVAILABLE';end if;
 if a.user_id=p_actor then raise exception 'INDEPENDENT_REVIEW_REQUIRED';end if;
 select m.role into reviewer_role from public.organization_memberships m
  join public.profiles p on p.id=m.user_id and p.status='active'
  where m.organization_id=a.organization_id and m.user_id=p_actor and m.active;
 if reviewer_role is null or reviewer_role not in ('owner','admin','manager','supervisor') then raise exception 'REVIEW_NOT_AUTHORIZED';end if;
 if reviewer_role not in ('owner','admin') and not exists(select 1 from public.organization_memberships m
  where m.organization_id=a.organization_id and m.user_id=a.user_id and m.active and m.reports_to=p_actor)
 then raise exception 'REVIEW_SCOPE_DENIED';end if;
 -- All five practices of the unit must be awaiting review; a partial unit cannot be approved.
 select count(*) filter(where status='submitted'),max(du.level_number) into submitted,lvl
  from public.organization_course_practice_drafts pd
  join public.draft_course_units du on du.course_key=pd.course_key and du.version=pd.version and du.unit_id=pd.unit_id
  where pd.assignment_id=p_assignment and pd.unit_id=p_unit;
 if submitted<>5 then raise exception 'UNIT_INCOMPLETE';end if;
 score=(p_accuracy+p_analysis+p_calculation+p_ethics+p_deliverable)*5;
 minimum=case when lvl>=12 then 90 when lvl>=8 then 88 when lvl>=4 then 84 else 80 end;
 result=case when not p_critical_error and score>=minimum
  and least(p_accuracy,p_analysis,p_calculation,p_ethics,p_deliverable)>=3 then 'approved' else 'needs_changes' end;
 select coalesce(max(attempt),0)+1 into next_attempt from public.organization_course_unit_reviews_drafts
  where assignment_id=p_assignment and unit_id=p_unit;
 insert into public.organization_course_unit_reviews_drafts(assignment_id,unit_id,attempt,reviewer_id,score_accuracy,score_analysis,
  score_calculation,score_ethics,score_deliverable,score_100,minimum_100,critical_error,feedback,unit_status)
 values(p_assignment,p_unit,next_attempt,p_actor,p_accuracy,p_analysis,p_calculation,p_ethics,p_deliverable,score,minimum,p_critical_error,p_feedback,result);
 update public.organization_course_practice_drafts set status=result,reviewed_at=now()
  where assignment_id=p_assignment and unit_id=p_unit and status='submitted';
 return result;
end $$;
revoke all on function public.review_draft_course_unit(uuid,uuid,text,int,int,int,int,int,boolean,text) from public,anon,authenticated;
grant execute on function public.review_draft_course_unit(uuid,uuid,text,int,int,int,int,int,boolean,text) to service_role;

-- ===== 20261024140000_draft_course_translations =====
-- SANDBOX ONLY · zona de abordaje. Additive: per-unit translations (beta, owner-approved, no native review).
-- Spanish stays the source of truth; practice IDs and minimum words are identical in every locale.
alter table public.draft_course_units add column if not exists translations jsonb not null default '{}'::jsonb
 check(jsonb_typeof(translations)='object');
create or replace function public.import_draft_course_version(p_course jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare k text=p_course->>'course_key';v text=p_course->>'version';h text=p_course->>'content_hash';existing text;u jsonb;
begin
 select content_hash into existing from public.draft_course_versions where course_key=k and version=v;
 if existing=h then return 'unchanged';end if;
 if existing is not null then raise exception 'VERSION_CONTENT_CHANGED';end if;
 if jsonb_array_length(p_course->'units')<>(p_course->>'unit_count')::int then raise exception 'UNIT_COUNT_MISMATCH';end if;
 insert into public.draft_course_versions(course_key,version,title,content_hash,unit_count,locale_states)
 values(k,v,p_course->>'title',h,(p_course->>'unit_count')::int,p_course->'locale_states');
 for u in select * from jsonb_array_elements(p_course->'units') loop
  insert into public.draft_course_units(course_key,version,unit_id,level_number,position,title,reading,practices,translations)
  values(k,v,u->>'unit_id',(u->>'level_number')::int,(u->>'position')::int,u->>'title',u->'reading',u->'practices',coalesce(u->'translations','{}'::jsonb));
  insert into public.draft_course_unit_keys(course_key,version,unit_id,instructor,practice_dataset)
  values(k,v,u->>'unit_id',u->'instructor',u->'practice_dataset');
 end loop;
 return 'imported';
end $$;
revoke all on function public.import_draft_course_version(jsonb) from public,anon,authenticated;
grant execute on function public.import_draft_course_version(jsonb) to service_role;

-- ===== publicación =====
-- Publishing is explicit and only possible after the owner's recorded approval (the table check enforces it too).
create or replace function public.publish_draft_course_version(p_course text,p_version text) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update public.draft_course_versions set published=true
 where course_key=p_course and version=p_version and academic_review='approved_by_owner';
 if not found then raise exception 'APPROVAL_REQUIRED_OR_UNKNOWN_VERSION';end if;
end $$;
revoke all on function public.publish_draft_course_version(text,text) from public,anon,authenticated;
grant execute on function public.publish_draft_course_version(text,text) to service_role;
