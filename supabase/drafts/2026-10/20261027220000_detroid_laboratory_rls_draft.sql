-- DRAFT ONLY — Detroid corporate laboratory persistence (Frente 04).
-- NOT a migration: do not apply to remote/production. Validated only in local PGlite
-- (scripts/detroid-laboratory-db-check.mjs). Mirrors lib/detroid/enterprise/access.ts
-- (mayUseLaboratory) and the EvaluationRepository / SealedTeamReviewSource contracts.
--
-- Depends on existing: public.profiles, public.organizations, public.organization_memberships,
-- public.organization_teams, public.organization_team_members, auth.uid().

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

-- Pending before any real migration (BLOCKED):
-- * Participant flows use the detroid_service_* functions (service_role, p_actor from getUser()).
--   The server must never forward the raw aggregate/journal to the browser.
-- * Concurrent-revocation test with two real connections (PGlite is single-connection).
-- * Lab/manager flows call the JWT functions with the user's session; only participant flows use service_role.
-- * Scenario graph validity stays in TS (shared engine); SQL trusts it only for content, not for
--   tenancy, rights, status or revision. Evaluation journal content likewise.
-- * Review by a real DBA before moving anything into supabase/migrations.
