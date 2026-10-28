-- Prepared migration — Detroid corporate laboratory persistence (Frente 04).
-- Not applied remotely. Apply only to a reconciled isolated database. Validated in local PGlite
-- (scripts/detroid-laboratory-db-check.mjs). Mirrors lib/detroid/enterprise/access.ts
-- (mayUseLaboratory) and the EvaluationRepository / SealedTeamReviewSource contracts.
--
-- Depends on existing: public.profiles, public.organizations, public.organization_memberships,
-- public.organization_teams, public.organization_team_members, auth.uid().

create schema if not exists codezero_private;

-- 1. Explicit laboratory grants. No implicit grants from can_brand / can_view / can_invite / manager role.
create table codezero_private.laboratory_grants (
 organization_id uuid not null, user_id uuid not null,
 permission text not null check (permission in ('read','edit','review','publish','assign')),
 team_id uuid, active boolean not null default true,
 foreign key (organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 foreign key (organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade
);
create unique index laboratory_grants_unique_idx on codezero_private.laboratory_grants
 (organization_id,user_id,permission,coalesce(team_id,'00000000-0000-0000-0000-000000000000'::uuid));

-- 2. Live authorization, evaluated per statement. Fail closed on any missing row.
create function codezero_private.lab_may_actor(p_actor uuid, p_org uuid, p_team uuid, p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1
  from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active
  join public.organizations o on o.id=p_org and o.active
  where p_actor is not null and p.id=p_actor and p.status='active'
    and p_permission in ('read','edit','review','publish','assign')
    and (m.role in ('owner','admin')
      or exists (select 1 from codezero_private.laboratory_grants g
        where g.organization_id=p_org and g.user_id=p.id and g.active and g.permission=p_permission
          and (g.team_id is null or g.team_id=p_team)))
 )
$$;
revoke all on function codezero_private.lab_may_actor(uuid,uuid,uuid,text) from public, anon, authenticated;
-- JWT form used by RLS policies. Only answers about auth.uid() itself, so authenticated may execute it.
create function codezero_private.lab_may(p_org uuid, p_team uuid, p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.lab_may_actor(auth.uid(),p_org,p_team,p_permission)
$$;
revoke all on function codezero_private.lab_may(uuid,uuid,text) from public, anon;
grant execute on function codezero_private.lab_may(uuid,uuid,text) to authenticated;

-- 3. Evaluation journals: one row per closed team assignment. Writes only through the RPC.
create table public.detroid_evaluation_journals (
 organization_id uuid not null, team_id uuid not null, assignment_id text not null
  check (assignment_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 cohort_month text not null check (cohort_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 revision integer not null check (revision >= 1),
 journal jsonb not null check (jsonb_typeof(journal)='object'),
 updated_at timestamptz not null default now(),
 primary key (organization_id,team_id,assignment_id),
 foreign key (organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade
);
alter table public.detroid_evaluation_journals enable row level security;
create policy detroid_evaluation_journals_review_read on public.detroid_evaluation_journals
 for select to authenticated using (codezero_private.lab_may(organization_id,team_id,'review'));
revoke insert, update, delete on public.detroid_evaluation_journals from authenticated, anon;
grant select on public.detroid_evaluation_journals to authenticated;

-- 4. Append-only audit + idempotency receipts, written in the same transaction as the journal.
create table public.detroid_evaluation_audit (
 organization_id uuid not null, team_id uuid not null, assignment_id text not null,
 sequence integer not null check (sequence >= 1),
 request_id text not null check (request_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 actor_id uuid not null, participant_id uuid not null,
 action text not null check (action in ('submit','review')),
 fingerprint text not null, at timestamptz not null default now(),
 primary key (organization_id,team_id,assignment_id,sequence),
 unique (organization_id,team_id,assignment_id,request_id),
 foreign key (organization_id,team_id,assignment_id)
  references public.detroid_evaluation_journals(organization_id,team_id,assignment_id) on delete restrict
);
alter table public.detroid_evaluation_audit enable row level security;
create policy detroid_evaluation_audit_review_read on public.detroid_evaluation_audit
 for select to authenticated using (codezero_private.lab_may(organization_id,team_id,'review'));
revoke insert, update, delete on public.detroid_evaluation_audit from authenticated, anon;
grant select on public.detroid_evaluation_audit to authenticated;
create function codezero_private.detroid_audit_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'AUDIT_IMMUTABLE' using errcode='42501'; end $$;
create trigger detroid_evaluation_audit_no_update before update or delete on public.detroid_evaluation_audit
 for each row execute function codezero_private.detroid_audit_immutable();

-- 5. Monthly seals: once sealed, journals of that team/month can no longer change.
create table public.detroid_team_review_seals (
 organization_id uuid not null, team_id uuid not null,
 cohort_month text not null check (cohort_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 sealed_at timestamptz not null default now(), sealed_by uuid not null,
 primary key (organization_id,team_id,cohort_month),
 foreign key (organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade
);
alter table public.detroid_team_review_seals enable row level security;
create policy detroid_team_review_seals_read on public.detroid_team_review_seals
 for select to authenticated using (codezero_private.lab_may(organization_id,team_id,'review'));
revoke insert, update, delete on public.detroid_team_review_seals from authenticated, anon;
grant select on public.detroid_team_review_seals to authenticated;
create trigger detroid_team_review_seals_no_update before update or delete on public.detroid_team_review_seals
 for each row execute function codezero_private.detroid_audit_immutable();
create function codezero_private.detroid_journal_not_sealed() returns trigger language plpgsql set search_path='' as $$
begin
 if exists (select 1 from public.detroid_team_review_seals s
   where s.organization_id=old.organization_id and s.team_id=old.team_id and s.cohort_month=old.cohort_month) then
  raise exception 'COHORT_SEALED' using errcode='42501';
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;
create trigger detroid_evaluation_journals_sealed before update or delete on public.detroid_evaluation_journals
 for each row execute function codezero_private.detroid_journal_not_sealed();

-- 6. Review RPC: authorization, lock, compare-and-swap, idempotency and audit in ONE transaction.
-- The TypeScript service validates the payload shape; this function enforces tenancy and atomicity.
create function public.detroid_record_evaluation_review(
 p_org uuid, p_team uuid, p_assignment text, p_participant uuid, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.detroid_evaluation_journals; v_prev public.detroid_evaluation_audit; v_last text;
begin
 if p_participant is null or p_org is null or p_team is null or p_assignment is null or p_request_id !~ '^[A-Za-z0-9_-]{1,100}$'
   or p_fingerprint is null or length(p_fingerprint) not between 16 and 128
   or p_next is null or jsonb_typeof(p_next)<>'object' then
  raise exception 'INVALID_REVIEW_REQUEST' using errcode='22023';
 end if;
 -- Row lock first, then re-check authorization: a revocation committed before this point is seen.
 select * into v_row from public.detroid_evaluation_journals
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment for update;
 -- Uniform NOT_FOUND for missing rows and missing permission (no cross-tenant probing).
 if not found or not codezero_private.lab_may(p_org,p_team,'review') then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 select * into v_prev from public.detroid_evaluation_audit
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment and request_id=p_request_id;
 if found then
  if v_prev.actor_id<>auth.uid() or v_prev.fingerprint<>p_fingerprint then
   raise exception 'IDEMPOTENCY_CONFLICT' using errcode='40001';
  end if;
  return v_row.revision; -- replay: same receipt, no new write
 end if;
 if v_row.revision<>p_expected_revision then
  raise exception 'REVISION_CONFLICT' using errcode='40001';
 end if;
 -- Human review of someone else's pending submission only: never self-review.
 if p_participant=auth.uid() then raise exception 'EVALUATION_REVIEW_DENIED' using errcode='42501'; end if;
 select a.action into v_last from public.detroid_evaluation_audit a
  where a.organization_id=p_org and a.team_id=p_team and a.assignment_id=p_assignment and a.participant_id=p_participant
  order by a.sequence desc limit 1;
 if v_last is distinct from 'submit' then raise exception 'EVALUATION_REVIEW_DENIED' using errcode='42501'; end if;
 update public.detroid_evaluation_journals
  set revision=revision+1, journal=p_next, updated_at=now()
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment;
 insert into public.detroid_evaluation_audit(organization_id,team_id,assignment_id,sequence,request_id,actor_id,participant_id,action,fingerprint)
  values (p_org,p_team,p_assignment,v_row.revision+1,p_request_id,auth.uid(),p_participant,'review',p_fingerprint);
 return v_row.revision+1;
end $$;
revoke all on function public.detroid_record_evaluation_review(uuid,uuid,text,uuid,integer,text,text,jsonb) from public, anon;
grant execute on function public.detroid_record_evaluation_review(uuid,uuid,text,uuid,integer,text,text,jsonb) to authenticated;

-- 7. Sealed team facts for team-recommendations (SealedTeamReviewSource). Returns null unless
-- the cohort is sealed AND the caller holds team-scoped 'review'. Active members only.
create function public.detroid_sealed_team_reviews(p_org uuid, p_team uuid, p_month text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_seal public.detroid_team_review_seals;
begin
 if not codezero_private.lab_may(p_org,p_team,'review') then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 select * into v_seal from public.detroid_team_review_seals
  where organization_id=p_org and team_id=p_team and cohort_month=p_month;
 if not found then return null; end if;
 return jsonb_build_object(
  'organizationId',p_org,'teamId',p_team,'cohortMonth',p_month,
  'sealedAt',to_char(v_seal.sealed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'activeTeamMemberIds',coalesce((select jsonb_agg(tm.user_id order by tm.user_id)
    from public.organization_team_members tm
    join public.organization_memberships m on m.organization_id=tm.organization_id and m.user_id=tm.user_id and m.active
    where tm.organization_id=p_org and tm.team_id=p_team),'[]'::jsonb),
  'evaluations',coalesce((select jsonb_agg(j.journal order by j.assignment_id)
    from public.detroid_evaluation_journals j
    where j.organization_id=p_org and j.team_id=p_team and j.cohort_month=p_month),'[]'::jsonb));
end $$;
revoke all on function public.detroid_sealed_team_reviews(uuid,uuid,text) from public, anon;
grant execute on function public.detroid_sealed_team_reviews(uuid,uuid,text) to authenticated;

-- 8. Active team membership (participants). Mirrors TeamRosterSource.requireMember.
create function codezero_private.lab_team_member(p_org uuid, p_team uuid, p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active
  join public.organizations o on o.id=p_org and o.active
  join public.organization_team_members tm on tm.organization_id=p_org and tm.team_id=p_team and tm.user_id=p.id
  where p.id=p_user and p.status='active')
$$;
revoke all on function codezero_private.lab_team_member(uuid,uuid,uuid) from public, anon;
grant execute on function codezero_private.lab_team_member(uuid,uuid,uuid) to authenticated;

-- 9. Team assignments. The TS service replays the scenario graph with the shared engine and
-- passes the resulting aggregate; SQL owns tenancy, actor rights, state machine, CAS and audit.
create table public.detroid_team_assignments (
 organization_id uuid not null, team_id uuid not null,
 assignment_id text not null check (assignment_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 cohort_month text not null check (cohort_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 status text not null check (status in ('pending','active','closed')),
 revision integer not null check (revision >= 1),
 aggregate jsonb not null check (jsonb_typeof(aggregate)='object'),
 updated_at timestamptz not null default now(),
 primary key (organization_id,team_id,assignment_id),
 foreign key (organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade
);
create table public.detroid_team_assignment_seats (
 organization_id uuid not null, team_id uuid not null, assignment_id text not null, user_id uuid not null,
 primary key (organization_id,team_id,assignment_id,user_id),
 foreign key (organization_id,team_id,assignment_id)
  references public.detroid_team_assignments(organization_id,team_id,assignment_id) on delete restrict,
 foreign key (organization_id,team_id,user_id)
  references public.organization_team_members(organization_id,team_id,user_id) on delete restrict
);
create table public.detroid_team_assignment_audit (
 organization_id uuid not null, team_id uuid not null, assignment_id text not null,
 sequence integer not null check (sequence >= 1),
 request_id text not null check (request_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 actor_id uuid not null, action text not null check (action in ('create','activate','decide','close')),
 fingerprint text not null, at timestamptz not null default now(),
 primary key (organization_id,team_id,assignment_id,sequence),
 unique (organization_id,team_id,assignment_id,request_id),
 foreign key (organization_id,team_id,assignment_id)
  references public.detroid_team_assignments(organization_id,team_id,assignment_id) on delete restrict
);
alter table public.detroid_team_assignments enable row level security;
alter table public.detroid_team_assignment_seats enable row level security;
alter table public.detroid_team_assignment_audit enable row level security;
-- Only lab readers may select the raw aggregate. It holds teammates' identities and raw reasons
-- that the participant view (team-simulation.ts learnerView) deliberately hides, so participants
-- must NOT read this table directly with their JWT. Participant reads stay BLOCKED (see end).
create policy detroid_team_assignments_read on public.detroid_team_assignments for select to authenticated using (
 codezero_private.lab_may(organization_id,team_id,'read'));
create policy detroid_team_assignment_seats_read on public.detroid_team_assignment_seats for select to authenticated using (
 codezero_private.lab_may(organization_id,team_id,'read') or
 (user_id=auth.uid() and codezero_private.lab_team_member(organization_id,team_id,auth.uid())));
create policy detroid_team_assignment_audit_read on public.detroid_team_assignment_audit for select to authenticated using (
 codezero_private.lab_may(organization_id,team_id,'read'));
revoke insert, update, delete on public.detroid_team_assignments, public.detroid_team_assignment_seats,
 public.detroid_team_assignment_audit from authenticated, anon;
grant select on public.detroid_team_assignments, public.detroid_team_assignment_seats,
 public.detroid_team_assignment_audit to authenticated;
create trigger detroid_team_assignment_audit_no_update before update or delete on public.detroid_team_assignment_audit
 for each row execute function codezero_private.detroid_audit_immutable();
create trigger detroid_team_assignment_seats_no_update before update or delete on public.detroid_team_assignment_seats
 for each row execute function codezero_private.detroid_audit_immutable();

create function codezero_private.detroid_apply_team_command_as(
 p_actor uuid,
 p_org uuid, p_team uuid, p_assignment text, p_action text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_seats uuid[], p_next jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.detroid_team_assignments; v_prev public.detroid_team_assignment_audit;
 v_status text; v_month text; v_seat uuid; v_revision integer;
begin
 if p_actor is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 if p_org is null or p_team is null or p_assignment !~ '^[A-Za-z0-9_-]{1,100}$'
   or p_action not in ('create','activate','decide','close') or p_expected_revision is null or p_expected_revision<0
   or p_request_id !~ '^[A-Za-z0-9_-]{1,100}$' or p_fingerprint is null or length(p_fingerprint) not between 16 and 128
   or p_next is null or jsonb_typeof(p_next)<>'object' then
  raise exception 'INVALID_TEAM_REQUEST' using errcode='22023';
 end if;
 -- Serialize per team (create) or per assignment (others), then authorize under the lock.
 perform 1 from public.organization_teams where organization_id=p_org and id=p_team for update;
 if not found then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 select * into v_row from public.detroid_team_assignments
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment for update;
 if p_action='decide' then
  if v_row is null or not codezero_private.lab_team_member(p_org,p_team,p_actor) or not exists (
    select 1 from public.detroid_team_assignment_seats s where s.organization_id=p_org and s.team_id=p_team
     and s.assignment_id=p_assignment and s.user_id=p_actor) then
   raise exception 'NOT_FOUND' using errcode='42501';
  end if;
 elsif not codezero_private.lab_may_actor(p_actor,p_org,p_team,'assign') then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 if v_row is not null then
  select * into v_prev from public.detroid_team_assignment_audit
   where organization_id=p_org and team_id=p_team and assignment_id=p_assignment and request_id=p_request_id;
  if found then
   if v_prev.actor_id<>p_actor or v_prev.fingerprint<>p_fingerprint or v_prev.action<>p_action then
    raise exception 'IDEMPOTENCY_CONFLICT' using errcode='40001';
   end if;
   return v_prev.sequence;
  end if;
 end if;
 if coalesce(v_row.revision,0)<>p_expected_revision then
  raise exception 'REVISION_CONFLICT' using errcode='40001';
 end if;
 v_revision := coalesce(v_row.revision,0)+1;
 if p_action='create' then
  if v_row is not null then raise exception 'TEAM_ASSIGNMENT_EXISTS' using errcode='23505'; end if;
  if p_seats is null or cardinality(p_seats)=0 or cardinality(p_seats)>50
    or cardinality(p_seats)<>(select count(distinct x) from unnest(p_seats) x) then
   raise exception 'INVALID_TEAM_REQUEST' using errcode='22023';
  end if;
  v_status := 'pending';
  v_month := to_char(now() at time zone 'UTC','YYYY-MM'); -- server clock, never client-supplied
 else
  if v_row is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
  if p_seats is not null then raise exception 'INVALID_TEAM_REQUEST' using errcode='22023'; end if;
  v_month := v_row.cohort_month;
  if exists (select 1 from public.detroid_team_review_seals s
    where s.organization_id=p_org and s.team_id=p_team and s.cohort_month=v_month) then
   raise exception 'COHORT_SEALED' using errcode='42501';
  end if;
  v_status := case p_action
   when 'activate' then case when v_row.status='pending' then 'active' end
   when 'decide' then case when v_row.status='active' then 'active' end
   when 'close' then case when v_row.status='active' then 'closed' end end;
  if v_status is null then raise exception 'INVALID_TEAM_TRANSITION' using errcode='22023'; end if;
 end if;
 -- The aggregate written must agree with the state machine computed here.
 if p_next->>'status' is distinct from v_status or (p_next->>'revision')::integer is distinct from v_revision
   or p_next->>'organizationId' is distinct from p_org::text or p_next->>'teamId' is distinct from p_team::text
   or p_next->>'assignmentId' is distinct from p_assignment then
  raise exception 'INCONSISTENT_TEAM_AGGREGATE' using errcode='22023';
 end if;
 if p_action='create' then
  -- Only an exact published snapshot of this organization (and team, if team-scoped) can be assigned.
  if not exists (select 1 from public.detroid_editorial_versions ev join public.detroid_editorial_scenarios es
     on es.organization_id=ev.organization_id and es.scenario_id=ev.scenario_id
    where ev.organization_id=p_org and ev.scenario_id=p_next->>'scenarioId'
     and ev.version=(p_next->>'scenarioVersion')::integer and ev.state='published'
     and ev.content_hash=p_next->>'scenarioHash' and (es.team_id is null or es.team_id=p_team)) then
   raise exception 'SCENARIO_NOT_PUBLISHED' using errcode='22023';
  end if;
  foreach v_seat in array p_seats loop
   if not codezero_private.lab_team_member(p_org,p_team,v_seat) then raise exception 'NOT_FOUND' using errcode='42501'; end if;
  end loop;
  insert into public.detroid_team_assignments values (p_org,p_team,p_assignment,v_month,v_status,v_revision,p_next,now());
  insert into public.detroid_team_assignment_seats select p_org,p_team,p_assignment,x from unnest(p_seats) x;
 else
  if p_action='activate' and exists (select 1 from public.detroid_team_assignment_seats s
    where s.organization_id=p_org and s.team_id=p_team and s.assignment_id=p_assignment
     and not codezero_private.lab_team_member(p_org,p_team,s.user_id)) then
   raise exception 'NOT_FOUND' using errcode='42501';
  end if;
  update public.detroid_team_assignments set status=v_status, revision=v_revision, aggregate=p_next, updated_at=now()
   where organization_id=p_org and team_id=p_team and assignment_id=p_assignment;
 end if;
 insert into public.detroid_team_assignment_audit(organization_id,team_id,assignment_id,sequence,request_id,actor_id,action,fingerprint)
  values (p_org,p_team,p_assignment,v_revision,p_request_id,p_actor,p_action,p_fingerprint);
 return v_revision;
end $$;
revoke all on function codezero_private.detroid_apply_team_command_as(uuid,uuid,uuid,text,text,integer,text,text,uuid[],jsonb) from public, anon, authenticated;
-- JWT entry point: the actor is the signed-in user.
create function public.detroid_apply_team_command(
 p_org uuid, p_team uuid, p_assignment text, p_action text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_seats uuid[], p_next jsonb)
returns integer language sql security definer set search_path='' as $$
 select codezero_private.detroid_apply_team_command_as(auth.uid(),p_org,p_team,p_assignment,p_action,p_expected_revision,p_request_id,p_fingerprint,p_seats,p_next)
$$;
revoke all on function public.detroid_apply_team_command(uuid,uuid,text,text,integer,text,text,uuid[],jsonb) from public, anon;
grant execute on function public.detroid_apply_team_command(uuid,uuid,text,text,integer,text,text,uuid[],jsonb) to authenticated;
-- Server entry point (option 1, same convention as detroid_attempt_store): service_role only.
-- p_actor MUST come from getUser()/workspaceUser() on the server, never from request JSON;
-- every right of p_actor is re-verified inside detroid_apply_team_command_as.
create function public.detroid_service_apply_team_command(p_actor uuid, 
 p_org uuid, p_team uuid, p_assignment text, p_action text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_seats uuid[], p_next jsonb)
returns integer language sql security definer set search_path='' as $$
 select codezero_private.detroid_apply_team_command_as(p_actor,p_org,p_team,p_assignment,p_action,p_expected_revision,p_request_id,p_fingerprint,p_seats,p_next)
$$;
revoke all on function public.detroid_service_apply_team_command(uuid,uuid,uuid,text,text,integer,text,text,uuid[],jsonb) from public, anon, authenticated;
grant execute on function public.detroid_service_apply_team_command(uuid,uuid,uuid,text,text,integer,text,text,uuid[],jsonb) to service_role;

-- 10. Participant submission: only a seat holder of a CLOSED assignment, for themself.
create function codezero_private.detroid_submit_evaluation_as(
 p_actor uuid,
 p_org uuid, p_team uuid, p_assignment text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_assign public.detroid_team_assignments; v_row public.detroid_evaluation_journals;
 v_prev public.detroid_evaluation_audit; v_last text; v_revision integer;
begin
 if p_actor is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 if p_org is null or p_team is null or p_assignment is null or p_expected_revision is null or p_expected_revision<0
   or p_request_id !~ '^[A-Za-z0-9_-]{1,100}$' or p_fingerprint is null or length(p_fingerprint) not between 16 and 128
   or p_next is null or jsonb_typeof(p_next)<>'object' then
  raise exception 'INVALID_EVALUATION_REQUEST' using errcode='22023';
 end if;
 select * into v_assign from public.detroid_team_assignments
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment for update;
 if v_assign is null or v_assign.status<>'closed' or not codezero_private.lab_team_member(p_org,p_team,p_actor)
   or not exists (select 1 from public.detroid_team_assignment_seats s where s.organization_id=p_org
     and s.team_id=p_team and s.assignment_id=p_assignment and s.user_id=p_actor) then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 if exists (select 1 from public.detroid_team_review_seals s
   where s.organization_id=p_org and s.team_id=p_team and s.cohort_month=v_assign.cohort_month) then
  raise exception 'COHORT_SEALED' using errcode='42501';
 end if;
 select * into v_row from public.detroid_evaluation_journals
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment for update;
 if v_row is not null then
  select * into v_prev from public.detroid_evaluation_audit
   where organization_id=p_org and team_id=p_team and assignment_id=p_assignment and request_id=p_request_id;
  if found then
   if v_prev.actor_id<>p_actor or v_prev.fingerprint<>p_fingerprint or v_prev.action<>'submit' then
    raise exception 'IDEMPOTENCY_CONFLICT' using errcode='40001';
   end if;
   return v_prev.sequence;
  end if;
 end if;
 if coalesce(v_row.revision,0)<>p_expected_revision then raise exception 'REVISION_CONFLICT' using errcode='40001'; end if;
 -- First submission, or resubmission only after a human asked for changes.
 select a.action into v_last from public.detroid_evaluation_audit a
  where a.organization_id=p_org and a.team_id=p_team and a.assignment_id=p_assignment and a.participant_id=p_actor
  order by a.sequence desc limit 1;
 if v_last='submit' or (v_last='review' and not exists (select 1 from public.detroid_evaluation_journals j,
   jsonb_array_elements(j.journal->'submissions') sub where j.organization_id=p_org and j.team_id=p_team
   and j.assignment_id=p_assignment and sub->>'participantId'=p_actor::text and sub->>'status'='needs_changes')) then
  raise exception 'EVALUATION_ALREADY_SUBMITTED' using errcode='23505';
 end if;
 v_revision := coalesce(v_row.revision,0)+1;
 if v_row is null then
  insert into public.detroid_evaluation_journals values (p_org,p_team,p_assignment,v_assign.cohort_month,v_revision,p_next,now());
 else
  update public.detroid_evaluation_journals set revision=v_revision, journal=p_next, updated_at=now()
   where organization_id=p_org and team_id=p_team and assignment_id=p_assignment;
 end if;
 insert into public.detroid_evaluation_audit(organization_id,team_id,assignment_id,sequence,request_id,actor_id,participant_id,action,fingerprint)
  values (p_org,p_team,p_assignment,v_revision,p_request_id,p_actor,p_actor,'submit',p_fingerprint);
 return v_revision;
end $$;
revoke all on function codezero_private.detroid_submit_evaluation_as(uuid,uuid,uuid,text,integer,text,text,jsonb) from public, anon, authenticated;
-- JWT entry point: the actor is the signed-in user.
create function public.detroid_submit_evaluation(
 p_org uuid, p_team uuid, p_assignment text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language sql security definer set search_path='' as $$
 select codezero_private.detroid_submit_evaluation_as(auth.uid(),p_org,p_team,p_assignment,p_expected_revision,p_request_id,p_fingerprint,p_next)
$$;
revoke all on function public.detroid_submit_evaluation(uuid,uuid,text,integer,text,text,jsonb) from public, anon;
grant execute on function public.detroid_submit_evaluation(uuid,uuid,text,integer,text,text,jsonb) to authenticated;
-- Server entry point (option 1, same convention as detroid_attempt_store): service_role only.
-- p_actor MUST come from getUser()/workspaceUser() on the server, never from request JSON;
-- every right of p_actor is re-verified inside detroid_submit_evaluation_as.
create function public.detroid_service_submit_evaluation(p_actor uuid, 
 p_org uuid, p_team uuid, p_assignment text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language sql security definer set search_path='' as $$
 select codezero_private.detroid_submit_evaluation_as(p_actor,p_org,p_team,p_assignment,p_expected_revision,p_request_id,p_fingerprint,p_next)
$$;
revoke all on function public.detroid_service_submit_evaluation(uuid,uuid,uuid,text,integer,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.detroid_service_submit_evaluation(uuid,uuid,uuid,text,integer,text,text,jsonb) to service_role;

-- 11. Sealing: organization owner/admin only, month fully elapsed (UTC), no open assignments.
create function public.detroid_seal_team_cohort(p_org uuid, p_team uuid, p_month text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_org is null or p_team is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
  raise exception 'INVALID_SEAL_REQUEST' using errcode='22023';
 end if;
 perform 1 from public.organization_teams where organization_id=p_org and id=p_team for update;
 if not found or not exists (select 1 from public.profiles p
   join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active
    and m.role in ('owner','admin')
   join public.organizations o on o.id=p_org and o.active
   where p.id=auth.uid() and p.status='active') then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 if now() < (to_date(p_month,'YYYY-MM') + interval '1 month') at time zone 'UTC' then
  raise exception 'SEAL_PERIOD_OPEN' using errcode='22023';
 end if;
 if exists (select 1 from public.detroid_team_assignments a where a.organization_id=p_org and a.team_id=p_team
   and a.cohort_month=p_month and a.status<>'closed') then
  raise exception 'SEAL_OPEN_ASSIGNMENTS' using errcode='22023';
 end if;
 insert into public.detroid_team_review_seals(organization_id,team_id,cohort_month,sealed_at,sealed_by)
  values (p_org,p_team,p_month,now(),auth.uid()); -- duplicate seal fails on primary key
end $$;
revoke all on function public.detroid_seal_team_cohort(uuid,uuid,text) from public, anon;
grant execute on function public.detroid_seal_team_cohort(uuid,uuid,text) to authenticated;

-- 12. Server reads for participant flows (option 1). service_role only; actor verified here.
-- The full aggregate/journal goes to the trusted server, which shapes the participant view
-- (learnerView); it is never returned to the browser as-is.
create function public.detroid_service_read_team_assignment(p_actor uuid, p_org uuid, p_team uuid, p_assignment text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if p_actor is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 if not codezero_private.lab_may_actor(p_actor,p_org,p_team,'read') and not (
   codezero_private.lab_team_member(p_org,p_team,p_actor) and exists (select 1 from public.detroid_team_assignment_seats s
    where s.organization_id=p_org and s.team_id=p_team and s.assignment_id=p_assignment and s.user_id=p_actor)) then
  return null; -- indistinguishable from missing
 end if;
 select aggregate into v from public.detroid_team_assignments
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment;
 return v;
end $$;
revoke all on function public.detroid_service_read_team_assignment(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.detroid_service_read_team_assignment(uuid,uuid,uuid,text) to service_role;
create function public.detroid_service_read_evaluation(p_actor uuid, p_org uuid, p_team uuid, p_assignment text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if p_actor is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 if not codezero_private.lab_may_actor(p_actor,p_org,p_team,'review') and not (
   codezero_private.lab_team_member(p_org,p_team,p_actor) and exists (select 1 from public.detroid_team_assignment_seats s
    where s.organization_id=p_org and s.team_id=p_team and s.assignment_id=p_assignment and s.user_id=p_actor)) then
  return null;
 end if;
 select journal into v from public.detroid_evaluation_journals
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment;
 return v;
end $$;
revoke all on function public.detroid_service_read_evaluation(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.detroid_service_read_evaluation(uuid,uuid,uuid,text) to service_role;

-- 13. Editorial cycle (versioning.ts editorialService). The aggregate JSON is the TS source of
-- truth; detroid_editorial_versions is a SQL projection used to ENFORCE the state machine,
-- separation of duties, privacy review and content immutability under the row lock.
create table public.detroid_editorial_scenarios (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 scenario_id text not null check (scenario_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 team_id uuid, revision integer not null check (revision >= 1),
 aggregate jsonb not null check (jsonb_typeof(aggregate)='object'),
 updated_at timestamptz not null default now(),
 primary key (organization_id,scenario_id),
 foreign key (organization_id,team_id) references public.organization_teams(organization_id,id) on delete cascade
);
create table public.detroid_editorial_versions (
 organization_id uuid not null, scenario_id text not null,
 version integer not null check (version between 1 and 100),
 state text not null check (state in ('draft','validated','in_review','published','archived')),
 content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
 created_by uuid not null, last_edited_by uuid not null,
 reviewer_id uuid, decision text check (decision in ('approve','request_changes')), privacy_reviewed boolean,
 primary key (organization_id,scenario_id,version),
 foreign key (organization_id,scenario_id) references public.detroid_editorial_scenarios(organization_id,scenario_id) on delete restrict,
 check ((state in ('published','archived')) <= (decision='approve' and privacy_reviewed is true and reviewer_id is not null
   and reviewer_id<>created_by and reviewer_id<>last_edited_by))
);
create table public.detroid_editorial_audit (
 organization_id uuid not null, scenario_id text not null,
 sequence integer not null check (sequence >= 1),
 request_id text not null check (request_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 actor_id uuid not null,
 action text not null check (action in ('save','validate','submit_review','review','publish','archive','fork')),
 version integer not null, from_state text, to_state text not null, content_hash text not null,
 fingerprint text not null, at timestamptz not null default now(),
 primary key (organization_id,scenario_id,sequence),
 unique (organization_id,scenario_id,request_id),
 foreign key (organization_id,scenario_id) references public.detroid_editorial_scenarios(organization_id,scenario_id) on delete restrict
);
alter table public.detroid_editorial_scenarios enable row level security;
alter table public.detroid_editorial_versions enable row level security;
alter table public.detroid_editorial_audit enable row level security;
create policy detroid_editorial_scenarios_read on public.detroid_editorial_scenarios for select to authenticated
 using (codezero_private.lab_may(organization_id,team_id,'read'));
create policy detroid_editorial_versions_read on public.detroid_editorial_versions for select to authenticated
 using (exists (select 1 from public.detroid_editorial_scenarios e where e.organization_id=detroid_editorial_versions.organization_id
  and e.scenario_id=detroid_editorial_versions.scenario_id and codezero_private.lab_may(e.organization_id,e.team_id,'read')));
create policy detroid_editorial_audit_read on public.detroid_editorial_audit for select to authenticated
 using (exists (select 1 from public.detroid_editorial_scenarios e where e.organization_id=detroid_editorial_audit.organization_id
  and e.scenario_id=detroid_editorial_audit.scenario_id and codezero_private.lab_may(e.organization_id,e.team_id,'read')));
revoke insert, update, delete on public.detroid_editorial_scenarios, public.detroid_editorial_versions,
 public.detroid_editorial_audit from authenticated, anon;
grant select on public.detroid_editorial_scenarios, public.detroid_editorial_versions, public.detroid_editorial_audit to authenticated;
create trigger detroid_editorial_audit_no_update before update or delete on public.detroid_editorial_audit
 for each row execute function codezero_private.detroid_audit_immutable();
-- Published/archived content can never change; archived is terminal.
create function codezero_private.detroid_editorial_version_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'IMMUTABLE_EDITORIAL_VERSION' using errcode='42501'; end if;
 if old.state in ('published','archived') and (
    new.content_hash<>old.content_hash or new.created_by<>old.created_by or new.last_edited_by<>old.last_edited_by
    or new.reviewer_id is distinct from old.reviewer_id or new.decision is distinct from old.decision
    or new.privacy_reviewed is distinct from old.privacy_reviewed
    or not ((old.state='published' and new.state in ('published','archived')) or (old.state='archived' and new.state='archived'))) then
  raise exception 'IMMUTABLE_EDITORIAL_VERSION' using errcode='42501';
 end if;
 return new;
end $$;
create trigger detroid_editorial_versions_guard before update or delete on public.detroid_editorial_versions
 for each row execute function codezero_private.detroid_editorial_version_guard();

create function codezero_private.detroid_apply_editorial_action_as(
 p_actor uuid, p_org uuid, p_team uuid, p_scenario text, p_version integer, p_action text,
 p_expected_revision integer, p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_agg public.detroid_editorial_scenarios; v_old public.detroid_editorial_versions; v_prev public.detroid_editorial_audit;
 v_new jsonb; v_state text; v_hash text; v_perm text; v_rev integer; v_review jsonb; v_from text;
begin
 if p_actor is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 if p_org is null or p_scenario !~ '^[A-Za-z0-9_-]{1,100}$' or p_version is null or p_version not between 1 and 100
   or p_action not in ('save','validate','submit_review','review','publish','archive','fork')
   or p_expected_revision is null or p_expected_revision<0 or p_request_id !~ '^[A-Za-z0-9_-]{1,100}$'
   or p_fingerprint is null or length(p_fingerprint) not between 16 and 128 or p_next is null or jsonb_typeof(p_next)<>'object' then
  raise exception 'INVALID_EDITORIAL_REQUEST' using errcode='22023';
 end if;
 v_perm := case when p_action='review' then 'review' when p_action in ('publish','archive') then 'publish' else 'edit' end;
 perform 1 from public.organizations where id=p_org for update; -- serializes first save per organization
 if not found then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 select * into v_agg from public.detroid_editorial_scenarios where organization_id=p_org and scenario_id=p_scenario for update;
 if (v_agg is not null and v_agg.team_id is distinct from p_team)
   or not codezero_private.lab_may_actor(p_actor,p_org,p_team,v_perm) then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 if v_agg is not null then
  select * into v_prev from public.detroid_editorial_audit where organization_id=p_org and scenario_id=p_scenario and request_id=p_request_id;
  if found then
   if v_prev.actor_id<>p_actor or v_prev.fingerprint<>p_fingerprint or v_prev.action<>p_action then
    raise exception 'IDEMPOTENCY_CONFLICT' using errcode='40001';
   end if;
   return v_prev.sequence;
  end if;
 end if;
 if coalesce(v_agg.revision,0)<>p_expected_revision then raise exception 'REVISION_CONFLICT' using errcode='40001'; end if;
 v_rev := coalesce(v_agg.revision,0)+1;
 if p_next->>'organizationId' is distinct from p_org::text or p_next->>'scenarioId' is distinct from p_scenario
   or (p_next->>'teamId') is distinct from p_team::text or (p_next->>'revision')::integer is distinct from v_rev then
  raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023';
 end if;
 select x into v_new from jsonb_array_elements(p_next->'versions') x where (x->>'version')::integer=p_version;
 if v_new is null then raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023'; end if;
 v_state := v_new->>'state'; v_hash := v_new->>'contentHash'; v_review := v_new->'review';
 select * into v_old from public.detroid_editorial_versions where organization_id=p_org and scenario_id=p_scenario and version=p_version for update;
 v_from := v_old.state;
 -- No other version may change as a side effect.
 if exists (select 1 from public.detroid_editorial_versions o where o.organization_id=p_org and o.scenario_id=p_scenario
   and o.version<>p_version and not exists (select 1 from jsonb_array_elements(p_next->'versions') x
    where (x->>'version')::integer=o.version and x->>'state'=o.state and x->>'contentHash'=o.content_hash))
   or (select count(*) from jsonb_array_elements(p_next->'versions'))
    <> (select count(*) from public.detroid_editorial_versions o where o.organization_id=p_org and o.scenario_id=p_scenario)
       + (v_old is null)::integer then
  raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023';
 end if;
 if p_action='save' then
  if v_old is null then
   if p_version<>1 or exists (select 1 from public.detroid_editorial_versions o where o.organization_id=p_org and o.scenario_id=p_scenario) then
    raise exception 'FORK_REQUIRED' using errcode='22023'; end if;
  elsif v_old.state<>'draft' then raise exception 'IMMUTABLE_EDITORIAL_VERSION' using errcode='42501';
  end if;
  if v_state<>'draft' or (v_new->>'lastEditedBy') is distinct from p_actor::text or jsonb_typeof(v_review)<>'null'
    or (v_old is null and (v_new->>'createdBy') is distinct from p_actor::text)
    or (v_old is not null and (v_new->>'createdBy') is distinct from v_old.created_by::text) then
   raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023';
  end if;
 elsif p_action='fork' then
  if v_old is not null or p_version<2 or not exists (select 1 from public.detroid_editorial_versions o where o.organization_id=p_org
    and o.scenario_id=p_scenario and o.version=p_version-1 and o.state in ('published','archived')) then
   raise exception 'INVALID_FORK' using errcode='22023'; end if;
  if v_state<>'draft' or (v_new->>'createdBy') is distinct from p_actor::text or jsonb_typeof(v_review)<>'null' then
   raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023'; end if;
 else
  if v_old is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
  -- Only save may change content; every other action keeps the exact reviewed snapshot.
  if v_hash<>v_old.content_hash or (v_new->>'createdBy') is distinct from v_old.created_by::text
    or (v_new->>'lastEditedBy') is distinct from v_old.last_edited_by::text then
   raise exception 'IMMUTABLE_EDITORIAL_VERSION' using errcode='42501'; end if;
  if p_action='validate' and (v_old.state='draft' and v_state='validated') is not true then raise exception 'INVALID_EDITORIAL_TRANSITION' using errcode='22023'; end if;
  if p_action='submit_review' and (v_old.state='validated' and v_state='in_review') is not true then raise exception 'INVALID_EDITORIAL_TRANSITION' using errcode='22023'; end if;
  if p_action='review' then
   if v_old.state<>'in_review' or v_old.decision is not distinct from 'approve' then raise exception 'INVALID_EDITORIAL_TRANSITION' using errcode='22023'; end if;
   if p_actor in (v_old.created_by,v_old.last_edited_by) then raise exception 'SEPARATION_OF_DUTIES' using errcode='42501'; end if;
   if (v_review->>'reviewerId') is distinct from p_actor::text or v_review->>'decision' not in ('approve','request_changes')
     or (v_review->>'decision'='approve' and (v_review->>'privacyReviewed')::boolean is not true)
     or v_state is distinct from (array['draft','in_review'])[1+(v_review->>'decision'='approve')::integer] then
    raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023'; end if;
  end if;
  -- IS NOT TRUE, not NOT(...): a missing decision is NULL and must still reject.
  if p_action='publish' and (v_old.state='in_review' and v_old.decision='approve' and v_old.privacy_reviewed and v_state='published') is not true then
   raise exception 'HUMAN_APPROVAL_REQUIRED' using errcode='42501'; end if;
  if p_action='archive' and (v_old.state='published' and v_state='archived') is not true then raise exception 'INVALID_EDITORIAL_TRANSITION' using errcode='22023'; end if;
 end if;
 if v_hash !~ '^[0-9a-f]{64}$' then raise exception 'INCONSISTENT_EDITORIAL_AGGREGATE' using errcode='22023'; end if;
 if v_agg is null then
  insert into public.detroid_editorial_scenarios values (p_org,p_scenario,p_team,v_rev,p_next,now());
 else
  update public.detroid_editorial_scenarios set revision=v_rev, aggregate=p_next, updated_at=now() where organization_id=p_org and scenario_id=p_scenario;
 end if;
 if v_old is null then
  insert into public.detroid_editorial_versions values (p_org,p_scenario,p_version,v_state,v_hash,p_actor,p_actor,null,null,null);
 else
  update public.detroid_editorial_versions set state=v_state, content_hash=v_hash, last_edited_by=(v_new->>'lastEditedBy')::uuid,
   reviewer_id=case when p_action='save' then null when p_action='review' then p_actor else reviewer_id end,
   decision=case when p_action='save' then null when p_action='review' then v_review->>'decision' else decision end,
   privacy_reviewed=case when p_action='save' then null when p_action='review' then (v_review->>'privacyReviewed')::boolean else privacy_reviewed end
   where organization_id=p_org and scenario_id=p_scenario and version=p_version;
 end if;
 insert into public.detroid_editorial_audit(organization_id,scenario_id,sequence,request_id,actor_id,action,version,from_state,to_state,content_hash,fingerprint)
  values (p_org,p_scenario,v_rev,p_request_id,p_actor,p_action,p_version,v_from,v_state,v_hash,p_fingerprint);
 return v_rev;
end $$;
revoke all on function codezero_private.detroid_apply_editorial_action_as(uuid,uuid,uuid,text,integer,text,integer,text,text,jsonb) from public, anon, authenticated;
create function public.detroid_apply_editorial_action(p_org uuid, p_team uuid, p_scenario text, p_version integer, p_action text,
 p_expected_revision integer, p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language sql security definer set search_path='' as $$
 select codezero_private.detroid_apply_editorial_action_as(auth.uid(),p_org,p_team,p_scenario,p_version,p_action,p_expected_revision,p_request_id,p_fingerprint,p_next)
$$;
revoke all on function public.detroid_apply_editorial_action(uuid,uuid,text,integer,text,integer,text,text,jsonb) from public, anon;
grant execute on function public.detroid_apply_editorial_action(uuid,uuid,text,integer,text,integer,text,text,jsonb) to authenticated;

-- 14. Published scenario for the server (team service, both lab and participant paths).
-- Returns the published/archived EditorialVersion only to a lab reader or an active member of the team.
create function public.detroid_service_read_published_scenario(p_actor uuid, p_org uuid, p_team uuid, p_scenario text, p_version integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_agg public.detroid_editorial_scenarios; v jsonb;
begin
 if p_actor is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 select * into v_agg from public.detroid_editorial_scenarios where organization_id=p_org and scenario_id=p_scenario;
 if v_agg is null or (v_agg.team_id is not null and v_agg.team_id<>p_team)
   or not (codezero_private.lab_may_actor(p_actor,p_org,p_team,'read') or codezero_private.lab_team_member(p_org,p_team,p_actor)) then
  return null;
 end if;
 if not exists (select 1 from public.detroid_editorial_versions ev where ev.organization_id=p_org and ev.scenario_id=p_scenario
   and ev.version=p_version and ev.state in ('published','archived')) then return null; end if;
 select x into v from jsonb_array_elements(v_agg.aggregate->'versions') x where (x->>'version')::integer=p_version;
 return v;
end $$;
revoke all on function public.detroid_service_read_published_scenario(uuid,uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.detroid_service_read_published_scenario(uuid,uuid,uuid,text,integer) to service_role;

-- 15. Organization analytics cohorts (analytics.ts SealedCorporateAnalyticsSource).
-- learning_evidence is a mutable one-row-per-activity table (and owner resets delete it), so
-- reading live tables at report time would let a "sealed" month drift. The seal therefore
-- MATERIALIZES the facts once and stores them immutably.
create table public.detroid_org_analytics_cohorts (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 cohort_month text not null check (cohort_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 sealed_at timestamptz not null, sealed_by uuid not null,
 facts jsonb not null check (jsonb_typeof(facts)='object'),
 primary key (organization_id,cohort_month)
);
alter table public.detroid_org_analytics_cohorts enable row level security;
-- No direct reads: the facts include per-person rows. Only the k-safe TS projection is exposed.
revoke all on public.detroid_org_analytics_cohorts from authenticated, anon;
create trigger detroid_org_analytics_cohorts_immutable before update or delete on public.detroid_org_analytics_cohorts
 for each row execute function codezero_private.detroid_audit_immutable();

create function public.detroid_seal_org_analytics(p_org uuid, p_month text)
returns void language plpgsql security definer set search_path='' as $$
declare v_at timestamptz := now(); v_facts jsonb;
begin
 if p_org is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'INVALID_SEAL_REQUEST' using errcode='22023'; end if;
 perform 1 from public.organizations where id=p_org for update;
 if not found or not exists (select 1 from public.profiles p
   join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active and m.role in ('owner','admin')
   join public.organizations o on o.id=p_org and o.active
   where p.id=auth.uid() and p.status='active') then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 if v_at < (to_date(p_month,'YYYY-MM') + interval '1 month') at time zone 'UTC' then
  raise exception 'SEAL_PERIOD_OPEN' using errcode='22023';
 end if;
 -- Every team that ran assignments that month must already be sealed (evaluations frozen).
 if exists (select 1 from public.detroid_team_assignments a where a.organization_id=p_org and a.cohort_month=p_month
   and not exists (select 1 from public.detroid_team_review_seals s where s.organization_id=p_org and s.team_id=a.team_id and s.cohort_month=p_month)) then
  raise exception 'SEAL_TEAMS_OPEN' using errcode='22023';
 end if;
 with seats as (
   select distinct s.user_id from public.detroid_team_assignment_seats s
   join public.detroid_team_assignments a using (organization_id,team_id,assignment_id)
   where a.organization_id=p_org and a.cohort_month=p_month),
 training as (
   select la.user_id, replace(la.activity_key,':','_') as activity_key,
    coalesce(le.completed and le.observed_at<=v_at,false) as completed
   from public.learning_assignments la
   left join public.learning_evidence le using (organization_id,user_id,activity_key)
   where la.organization_id=p_org and to_char(la.created_at at time zone 'UTC','YYYY-MM')=p_month),
 members as (
   select user_id from public.organization_memberships where organization_id=p_org and active
   union select user_id from seats union select user_id from training)
 select jsonb_build_object(
   'organizationId',p_org,'cohortMonth',p_month,
   'sealedAt',to_char(v_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'activeMemberIds',coalesce((select jsonb_agg(user_id order by user_id) from members),'[]'::jsonb),
   'assignments',coalesce((select jsonb_agg(a.aggregate order by a.team_id,a.assignment_id) from public.detroid_team_assignments a
     where a.organization_id=p_org and a.cohort_month=p_month),'[]'::jsonb),
   'evaluations',coalesce((select jsonb_agg(j.journal order by j.team_id,j.assignment_id) from public.detroid_evaluation_journals j
     where j.organization_id=p_org and j.cohort_month=p_month),'[]'::jsonb),
   'trainingAssignments',coalesce((select jsonb_agg(jsonb_build_object('userId',user_id,'activityKey',activity_key,'completed',completed)
     order by user_id,activity_key) from training),'[]'::jsonb))
 into v_facts;
 insert into public.detroid_org_analytics_cohorts values (p_org,p_month,v_at,auth.uid(),v_facts); -- second seal fails on PK
end $$;
revoke all on function public.detroid_seal_org_analytics(uuid,text) from public, anon;
grant execute on function public.detroid_seal_org_analytics(uuid,text) to authenticated;

-- Organization-scoped 'read' only (owner/admin or an org-wide grant; a team grant is not enough).
-- Returns per-person facts to the trusted server, which must only emit corporateAnalyticsProjection.
create function public.detroid_service_sealed_org_cohort(p_actor uuid, p_org uuid, p_month text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if p_actor is null or not codezero_private.lab_may_actor(p_actor,p_org,null,'read') then
  raise exception 'NOT_FOUND' using errcode='42501';
 end if;
 select facts into v from public.detroid_org_analytics_cohorts where organization_id=p_org and cohort_month=p_month;
 return v;
end $$;
revoke all on function public.detroid_service_sealed_org_cohort(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.detroid_service_sealed_org_cohort(uuid,uuid,text) to service_role;

-- 16. Fictional company library (company-library.ts). Same lifecycle as the editorial cycle,
-- minus validation: draft -> in_review -> (approved by a different person with privacy review)
-- -> published -> archived; edits fork a new version. Organization-scoped.
create table public.detroid_company_library (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 company_id text not null check (company_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 revision integer not null check (revision >= 1),
 aggregate jsonb not null check (jsonb_typeof(aggregate)='object'),
 updated_at timestamptz not null default now(),
 primary key (organization_id,company_id)
);
create table public.detroid_company_versions (
 organization_id uuid not null, company_id text not null,
 version integer not null check (version between 1 and 100),
 state text not null check (state in ('draft','in_review','published','archived')),
 content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
 created_by uuid not null, last_edited_by uuid not null,
 reviewer_id uuid, decision text check (decision in ('approve','request_changes')), privacy_reviewed boolean,
 primary key (organization_id,company_id,version),
 foreign key (organization_id,company_id) references public.detroid_company_library(organization_id,company_id) on delete restrict,
 check ((state in ('published','archived')) <= (decision='approve' and privacy_reviewed is true and reviewer_id is not null
   and reviewer_id<>created_by and reviewer_id<>last_edited_by))
);
create table public.detroid_company_audit (
 organization_id uuid not null, company_id text not null, sequence integer not null check (sequence >= 1),
 request_id text not null check (request_id ~ '^[A-Za-z0-9_-]{1,100}$'), actor_id uuid not null,
 action text not null check (action in ('save','submit_review','review','publish','archive','fork')),
 version integer not null, from_state text, to_state text not null, content_hash text not null,
 fingerprint text not null, at timestamptz not null default now(),
 primary key (organization_id,company_id,sequence), unique (organization_id,company_id,request_id),
 foreign key (organization_id,company_id) references public.detroid_company_library(organization_id,company_id) on delete restrict
);
alter table public.detroid_company_library enable row level security;
alter table public.detroid_company_versions enable row level security;
alter table public.detroid_company_audit enable row level security;
create policy detroid_company_library_read on public.detroid_company_library for select to authenticated using (codezero_private.lab_may(organization_id,null,'read'));
create policy detroid_company_versions_read on public.detroid_company_versions for select to authenticated using (codezero_private.lab_may(organization_id,null,'read'));
create policy detroid_company_audit_read on public.detroid_company_audit for select to authenticated using (codezero_private.lab_may(organization_id,null,'read'));
revoke insert, update, delete on public.detroid_company_library, public.detroid_company_versions, public.detroid_company_audit from authenticated, anon;
grant select on public.detroid_company_library, public.detroid_company_versions, public.detroid_company_audit to authenticated;
create trigger detroid_company_audit_no_update before update or delete on public.detroid_company_audit
 for each row execute function codezero_private.detroid_audit_immutable();
create trigger detroid_company_versions_guard before update or delete on public.detroid_company_versions
 for each row execute function codezero_private.detroid_editorial_version_guard();

create function public.detroid_apply_company_action(p_org uuid, p_company text, p_version integer, p_action text,
 p_expected_revision integer, p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_actor uuid := auth.uid(); v_lib public.detroid_company_library; v_old public.detroid_company_versions;
 v_prev public.detroid_company_audit; v_new jsonb; v_state text; v_hash text; v_review jsonb; v_rev integer; v_perm text;
begin
 if v_actor is null or p_org is null or p_company !~ '^[A-Za-z0-9_-]{1,100}$' or p_version is null or p_version not between 1 and 100
   or p_action not in ('save','submit_review','review','publish','archive','fork') or p_expected_revision is null or p_expected_revision<0
   or p_request_id !~ '^[A-Za-z0-9_-]{1,100}$' or p_fingerprint is null or length(p_fingerprint) not between 16 and 128
   or p_next is null or jsonb_typeof(p_next)<>'object' then
  raise exception 'INVALID_COMPANY_REQUEST' using errcode='22023';
 end if;
 v_perm := case when p_action='review' then 'review' when p_action in ('publish','archive') then 'publish' else 'edit' end;
 perform 1 from public.organizations where id=p_org for update;
 if not found or not codezero_private.lab_may_actor(v_actor,p_org,null,v_perm) then raise exception 'NOT_FOUND' using errcode='42501'; end if;
 select * into v_lib from public.detroid_company_library where organization_id=p_org and company_id=p_company for update;
 if v_lib is not null then
  select * into v_prev from public.detroid_company_audit where organization_id=p_org and company_id=p_company and request_id=p_request_id;
  if found then
   if v_prev.actor_id<>v_actor or v_prev.fingerprint<>p_fingerprint or v_prev.action<>p_action then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='40001'; end if;
   return v_prev.sequence;
  end if;
 end if;
 if coalesce(v_lib.revision,0)<>p_expected_revision then raise exception 'REVISION_CONFLICT' using errcode='40001'; end if;
 v_rev := coalesce(v_lib.revision,0)+1;
 if p_next->>'organizationId' is distinct from p_org::text or p_next->>'companyId' is distinct from p_company
   or (p_next->>'revision')::integer is distinct from v_rev then raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023'; end if;
 select x into v_new from jsonb_array_elements(p_next->'versions') x where (x->>'version')::integer=p_version;
 if v_new is null or v_new#>>'{company,dataClassification}' is distinct from 'synthetic' then raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023'; end if;
 v_state := v_new->>'state'; v_hash := v_new->>'contentHash'; v_review := v_new->'review';
 if v_hash !~ '^[0-9a-f]{64}$' then raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023'; end if;
 select * into v_old from public.detroid_company_versions where organization_id=p_org and company_id=p_company and version=p_version for update;
 if exists (select 1 from public.detroid_company_versions o where o.organization_id=p_org and o.company_id=p_company and o.version<>p_version
    and not exists (select 1 from jsonb_array_elements(p_next->'versions') x where (x->>'version')::integer=o.version and x->>'state'=o.state and x->>'contentHash'=o.content_hash))
   or (select count(*) from jsonb_array_elements(p_next->'versions'))
    <> (select count(*) from public.detroid_company_versions o where o.organization_id=p_org and o.company_id=p_company) + (v_old is null)::integer then
  raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023';
 end if;
 if p_action='save' then
  if v_old is null and (p_version<>1 or exists (select 1 from public.detroid_company_versions o where o.organization_id=p_org and o.company_id=p_company)) then
   raise exception 'FORK_REQUIRED' using errcode='22023'; end if;
  if v_old is not null and v_old.state<>'draft' then raise exception 'IMMUTABLE_COMPANY_VERSION' using errcode='42501'; end if;
  if (v_state='draft' and (v_new->>'lastEditedBy')=v_actor::text and jsonb_typeof(v_review)='null'
    and (v_new->>'createdBy')=coalesce(v_old.created_by,v_actor)::text) is not true then
   raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023'; end if;
 elsif p_action='fork' then
  if v_old is not null or p_version<2 or not exists (select 1 from public.detroid_company_versions o where o.organization_id=p_org
    and o.company_id=p_company and o.version=p_version-1 and o.state in ('published','archived') and o.content_hash=v_hash) then
   raise exception 'INVALID_FORK' using errcode='22023'; end if;
  if (v_state='draft' and (v_new->>'createdBy')=v_actor::text and jsonb_typeof(v_review)='null') is not true then
   raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023'; end if;
 else
  if v_old is null then raise exception 'NOT_FOUND' using errcode='42501'; end if;
  if (v_hash=v_old.content_hash and (v_new->>'createdBy')=v_old.created_by::text and (v_new->>'lastEditedBy')=v_old.last_edited_by::text) is not true then
   raise exception 'IMMUTABLE_COMPANY_VERSION' using errcode='42501'; end if;
  if p_action='submit_review' and (v_old.state='draft' and v_state='in_review') is not true then raise exception 'INVALID_COMPANY_TRANSITION' using errcode='22023'; end if;
  if p_action='review' then
   if v_old.state<>'in_review' or v_old.decision is not distinct from 'approve' then raise exception 'INVALID_COMPANY_TRANSITION' using errcode='22023'; end if;
   if v_actor in (v_old.created_by,v_old.last_edited_by) then raise exception 'SEPARATION_OF_DUTIES' using errcode='42501'; end if;
   if ((v_review->>'reviewerId')=v_actor::text and v_review->>'decision' in ('approve','request_changes')
     and (v_review->>'decision'<>'approve' or (v_review->>'privacyReviewed')::boolean is true)
     and v_state=(array['draft','in_review'])[1+(v_review->>'decision'='approve')::integer]) is not true then
    raise exception 'INCONSISTENT_COMPANY_AGGREGATE' using errcode='22023'; end if;
  end if;
  if p_action='publish' and (v_old.state='in_review' and v_old.decision='approve' and v_old.privacy_reviewed and v_state='published') is not true then
   raise exception 'HUMAN_APPROVAL_REQUIRED' using errcode='42501'; end if;
  if p_action='archive' and (v_old.state='published' and v_state='archived') is not true then raise exception 'INVALID_COMPANY_TRANSITION' using errcode='22023'; end if;
 end if;
 if v_lib is null then insert into public.detroid_company_library values (p_org,p_company,v_rev,p_next,now());
 else update public.detroid_company_library set revision=v_rev, aggregate=p_next, updated_at=now() where organization_id=p_org and company_id=p_company; end if;
 if v_old is null then
  insert into public.detroid_company_versions values (p_org,p_company,p_version,v_state,v_hash,v_actor,v_actor,null,null,null);
 else
  update public.detroid_company_versions set state=v_state, content_hash=v_hash, last_edited_by=(v_new->>'lastEditedBy')::uuid,
   reviewer_id=case when p_action='save' then null when p_action='review' then v_actor else reviewer_id end,
   decision=case when p_action='save' then null when p_action='review' then v_review->>'decision' else decision end,
   privacy_reviewed=case when p_action='save' then null when p_action='review' then (v_review->>'privacyReviewed')::boolean else privacy_reviewed end
   where organization_id=p_org and company_id=p_company and version=p_version;
 end if;
 insert into public.detroid_company_audit(organization_id,company_id,sequence,request_id,actor_id,action,version,from_state,to_state,content_hash,fingerprint)
  values (p_org,p_company,v_rev,p_request_id,v_actor,p_action,p_version,v_old.state,v_state,v_hash,p_fingerprint);
 return v_rev;
end $$;
revoke all on function public.detroid_apply_company_action(uuid,text,integer,text,integer,text,text,jsonb) from public, anon;
grant execute on function public.detroid_apply_company_action(uuid,text,integer,text,integer,text,text,jsonb) to authenticated;

-- Pending before any real migration (BLOCKED):
-- * Participant flows use the detroid_service_* functions (service_role, p_actor from getUser()).
--   The server must never forward the raw aggregate/journal to the browser.
-- * Concurrent-revocation test with two real connections (PGlite is single-connection).
-- * Lab/manager flows call the JWT functions with the user's session; only participant flows use service_role.
-- * Scenario graph validity stays in TS (shared engine); SQL trusts it only for content, not for
--   tenancy, rights, status or revision. Evaluation journal content likewise.
-- * Human DBA review remains pending before installation; promotion to a prepared
--   migration is authorized for this candidate and does not install the schema.

-- Trusted read bridge: actor is bound to getUser() in the server. No JWT client
-- can impersonate another actor through this RPC. No mutable user_metadata.
create function public.detroid_laboratory_access_snapshot(p_actor uuid,p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'profile',jsonb_build_object('id',p.id,'status',p.status),
  'organization',jsonb_build_object('id',o.id,'active',o.active),
  'membership',jsonb_build_object('organizationId',m.organization_id,'userId',m.user_id,'role',m.role,'active',m.active),
  'laboratoryGrants',coalesce((select jsonb_agg(jsonb_build_object(
    'organizationId',g.organization_id,'userId',g.user_id,'permission',g.permission,'teamId',g.team_id,'active',g.active))
    from codezero_private.laboratory_grants g where g.organization_id=p_org and g.user_id=p_actor and g.active),'[]'::jsonb))
 from public.profiles p
 join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active
 join public.organizations o on o.id=m.organization_id and o.active
 where p.id=p_actor and p.status='active'
$$;
revoke all on function public.detroid_laboratory_access_snapshot(uuid,uuid) from public,anon,authenticated;
grant execute on function public.detroid_laboratory_access_snapshot(uuid,uuid) to service_role;
grant usage on schema codezero_private to service_role;
grant select on codezero_private.laboratory_grants to service_role;
grant select on public.profiles,public.organizations,public.organization_memberships to service_role;
