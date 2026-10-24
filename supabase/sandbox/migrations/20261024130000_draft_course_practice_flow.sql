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
