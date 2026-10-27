-- C4 · Corporate lab persistence. DRAFT for local QA only (not installed).
-- Proposals are not assignments. Reviews are per participant and criterion, append-only
-- (corrections add a revision). Shared outcomes are never attributed to individuals.
-- Nothing here writes learning_evidence_history: reconciliation stays with B2 owners.

create table public.lab_template_criteria (
 template_key text not null, template_version int not null, criterion_key text not null,
 reviewer_role text not null check (reviewer_role in ('manager','admin')),
 primary key (template_key, template_version, criterion_key)
);
insert into public.lab_template_criteria values
 ('cs-am-renewal-adoption',1,'investigate-before-commitment','manager'),
 ('cs-am-renewal-adoption',1,'contrast-adoption-hypothesis','manager'),
 ('cs-am-renewal-adoption',1,'coordinate-scope-and-capacity','manager'),
 ('cs-am-renewal-adoption',1,'justify-renewal-commitment','manager'),
 ('cs-am-renewal-adoption',1,'review-impact-and-recovery','manager');

create table public.lab_assignment_proposals (
 id uuid primary key, organization_id uuid not null, user_id uuid not null,
 template_key text not null, template_version int not null,
 competencies text[] not null check (cardinality(competencies) between 1 and 10),
 proposed_by uuid not null, state text not null default 'proposed' check (state in ('proposed','accepted','discarded')),
 decided_by uuid null, decided_at timestamptz null, request_id uuid not null, created_at timestamptz not null default now(),
 unique (proposed_by, request_id)
);
create unique index lab_one_open_proposal on public.lab_assignment_proposals(organization_id,user_id,template_key,template_version) where state='proposed';
create table public.lab_runs (
 id uuid primary key, organization_id uuid not null, template_key text not null, template_version int not null,
 created_by uuid not null, state text not null default 'open' check (state in ('open','closed')), created_at timestamptz not null default now()
);
create table public.lab_participants (run_id uuid not null references public.lab_runs(id), user_id uuid not null, primary key (run_id,user_id));
create table public.lab_criterion_reviews (
 run_id uuid not null references public.lab_runs(id), user_id uuid not null, criterion_key text not null, revision int not null check (revision>=1),
 decision text not null check (decision in ('meets','partially','not_yet')), feedback text not null check (length(feedback) between 1 and 2000),
 reviewer_id uuid not null, created_at timestamptz not null default now(),
 primary key (run_id,user_id,criterion_key,revision), check (reviewer_id<>user_id)
);
create table public.lab_shared_outcomes (
 run_id uuid primary key references public.lab_runs(id), summary text not null check (length(summary) between 1 and 2000),
 reviewed_by uuid not null, created_at timestamptz not null default now()
);

alter table public.lab_template_criteria enable row level security;
alter table public.lab_assignment_proposals enable row level security;
alter table public.lab_runs enable row level security;
alter table public.lab_participants enable row level security;
alter table public.lab_criterion_reviews enable row level security;
alter table public.lab_shared_outcomes enable row level security;
revoke all on public.lab_template_criteria,public.lab_assignment_proposals,public.lab_runs,public.lab_participants,public.lab_criterion_reviews,public.lab_shared_outcomes from public,anon,authenticated;
grant select on public.lab_template_criteria,public.lab_assignment_proposals,public.lab_runs,public.lab_participants,public.lab_criterion_reviews,public.lab_shared_outcomes to authenticated;

-- Leader of a target: live access row + non-learner role, in an active organization.
create function public.lab_leads(p_org uuid, p_target uuid, p_admin boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from codezero_private.organization_access a
  join public.organizations o on o.id=a.organization_id and o.active
  join public.organization_memberships v on v.organization_id=a.organization_id and v.user_id=a.viewer_id and v.active
  join public.organization_memberships t on t.organization_id=a.organization_id and t.user_id=a.target_id and t.active
  join public.profiles p on p.id=a.viewer_id and p.status='active'
  where a.organization_id=p_org and a.viewer_id=(select auth.uid()) and a.target_id=p_target and a.viewer_id<>a.target_id
   and v.role in ('owner','admin','manager','supervisor') and (not p_admin or v.role in ('owner','admin')));
$$;
revoke all on function public.lab_leads(uuid,uuid,boolean) from public,anon;
grant execute on function public.lab_leads(uuid,uuid,boolean) to authenticated;

create policy lab_criteria_read on public.lab_template_criteria for select to authenticated using (true);
create policy lab_proposals_leaders on public.lab_assignment_proposals for select to authenticated using (public.lab_leads(organization_id,user_id));
-- Visibility helpers are definer functions so policies never query each other (no RLS recursion).
create function public.lab_can_see(p_run uuid, p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_user=(select auth.uid()) or exists(select 1 from public.lab_runs r where r.id=p_run and public.lab_leads(r.organization_id,p_user));
$$;
create function public.lab_run_visible(p_run uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab_participants p where p.run_id=p_run and public.lab_can_see(p_run,p.user_id));
$$;
revoke all on function public.lab_can_see(uuid,uuid),public.lab_run_visible(uuid) from public,anon;
grant execute on function public.lab_can_see(uuid,uuid),public.lab_run_visible(uuid) to authenticated;
create policy lab_runs_read on public.lab_runs for select to authenticated using (public.lab_run_visible(id));
create policy lab_participants_read on public.lab_participants for select to authenticated using (public.lab_can_see(run_id,user_id));
create policy lab_reviews_read on public.lab_criterion_reviews for select to authenticated using (public.lab_can_see(run_id,user_id));
create policy lab_outcomes_read on public.lab_shared_outcomes for select to authenticated using (public.lab_run_visible(run_id));

create function public.propose_lab_assignment(p_id uuid,p_org uuid,p_user uuid,p_template text,p_version int,p_competencies text[],p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); previous public.lab_assignment_proposals%rowtype;
begin
 if me is null or not public.lab_leads(p_org,p_user) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if not exists(select 1 from public.lab_template_criteria where template_key=p_template and template_version=p_version) then raise exception 'UNKNOWN_TEMPLATE'; end if;
 select * into previous from public.lab_assignment_proposals where proposed_by=me and request_id=p_request;
 if found then
  if previous.organization_id<>p_org or previous.user_id<>p_user or previous.template_key<>p_template or previous.template_version<>p_version
   or previous.competencies<>p_competencies then raise exception 'REQUEST_CONFLICT'; end if;
  return jsonb_build_object('applied',false,'id',previous.id);
 end if;
 insert into public.lab_assignment_proposals(id,organization_id,user_id,template_key,template_version,competencies,proposed_by,request_id)
 values(p_id,p_org,p_user,p_template,p_version,p_competencies,me,p_request);
 return jsonb_build_object('applied',true,'id',p_id);
exception when unique_violation then raise exception 'PROPOSAL_EXISTS';
end;
$$;
create function public.decide_lab_proposal(p_id uuid,p_decision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); row public.lab_assignment_proposals%rowtype;
begin
 if p_decision not in ('accepted','discarded') then raise exception 'INVALID_DECISION'; end if;
 select * into row from public.lab_assignment_proposals where id=p_id for update;
 if not found or me is null or not public.lab_leads(row.organization_id,row.user_id) then raise exception 'NOT_FOUND'; end if;
 if row.state<>'proposed' then
  if row.state=p_decision then return jsonb_build_object('applied',false,'state',row.state); end if;
  raise exception 'ALREADY_DECIDED';
 end if;
 update public.lab_assignment_proposals set state=p_decision,decided_by=me,decided_at=now() where id=p_id;
 return jsonb_build_object('applied',true,'state',p_decision);
end;
$$;
create function public.open_lab_run(p_id uuid,p_org uuid,p_template text,p_version int,p_participants uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); u uuid;
begin
 if me is null or cardinality(p_participants) is null or cardinality(p_participants)<1 or cardinality(p_participants)>50 then raise exception 'INVALID_RUN'; end if;
 if not exists(select 1 from public.lab_template_criteria where template_key=p_template and template_version=p_version) then raise exception 'UNKNOWN_TEMPLATE'; end if;
 foreach u in array p_participants loop
  if not public.lab_leads(p_org,u) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 end loop;
 if exists(select 1 from public.lab_runs where id=p_id) then
  if exists(select 1 from public.lab_runs where id=p_id and (organization_id<>p_org or template_key<>p_template or template_version<>p_version or created_by<>me))
   or (select array_agg(user_id order by user_id) from public.lab_participants where run_id=p_id) is distinct from (select array_agg(distinct x order by x) from unnest(p_participants) x)
   then raise exception 'REQUEST_CONFLICT'; end if;
  return jsonb_build_object('applied',false,'id',p_id);
 end if;
 insert into public.lab_runs(id,organization_id,template_key,template_version,created_by) values(p_id,p_org,p_template,p_version,me);
 insert into public.lab_participants select p_id,x from (select distinct unnest(p_participants) x) d;
 return jsonb_build_object('applied',true,'id',p_id);
end;
$$;
-- Optimistic revision: a correction must name the revision it replaces; history is kept.
create function public.record_lab_review(p_run uuid,p_user uuid,p_criterion text,p_decision text,p_feedback text,p_expected int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); run public.lab_runs%rowtype; role_needed text; current_rev int;
begin
 select * into run from public.lab_runs where id=p_run for update;
 if not found or me is null or me=p_user or not exists(select 1 from public.lab_participants where run_id=p_run and user_id=p_user) then raise exception 'NOT_FOUND'; end if;
 select reviewer_role into role_needed from public.lab_template_criteria where template_key=run.template_key and template_version=run.template_version and criterion_key=p_criterion;
 if not found then raise exception 'UNKNOWN_CRITERION'; end if;
 if not public.lab_leads(run.organization_id,p_user,role_needed='admin') then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if run.state<>'open' then raise exception 'RUN_CLOSED'; end if;
 select coalesce(max(revision),0) into current_rev from public.lab_criterion_reviews where run_id=p_run and user_id=p_user and criterion_key=p_criterion;
 if current_rev<>p_expected then raise exception 'REVISION_CONFLICT'; end if;
 insert into public.lab_criterion_reviews(run_id,user_id,criterion_key,revision,decision,feedback,reviewer_id) values(p_run,p_user,p_criterion,current_rev+1,p_decision,p_feedback,me);
 return jsonb_build_object('revision',current_rev+1);
end;
$$;
create function public.record_lab_shared_outcome(p_run uuid,p_summary text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); run public.lab_runs%rowtype;
begin
 select * into run from public.lab_runs where id=p_run;
 if not found or me is null or exists(select 1 from public.lab_participants p where p.run_id=p_run and (p.user_id=me or not public.lab_leads(run.organization_id,p.user_id)))
  then raise exception 'NOT_FOUND'; end if;
 insert into public.lab_shared_outcomes(run_id,summary,reviewed_by) values(p_run,p_summary,me);
 return jsonb_build_object('applied',true);
exception when unique_violation then raise exception 'OUTCOME_EXISTS';
end;
$$;
revoke all on function public.propose_lab_assignment(uuid,uuid,uuid,text,int,text[],uuid),public.decide_lab_proposal(uuid,text),
 public.open_lab_run(uuid,uuid,text,int,uuid[]),public.record_lab_review(uuid,uuid,text,text,text,int),public.record_lab_shared_outcome(uuid,text) from public,anon;
grant execute on function public.propose_lab_assignment(uuid,uuid,uuid,text,int,text[],uuid),public.decide_lab_proposal(uuid,text),
 public.open_lab_run(uuid,uuid,text,int,uuid[]),public.record_lab_review(uuid,uuid,text,text,text,int),public.record_lab_shared_outcome(uuid,text) to authenticated;
