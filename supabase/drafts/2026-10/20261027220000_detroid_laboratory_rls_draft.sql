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
create function codezero_private.lab_may(p_org uuid, p_team uuid, p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1
  from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active
  join public.organizations o on o.id=p_org and o.active
  where p.id=auth.uid() and p.status='active'
    and p_permission in ('read','edit','review','publish','assign')
    and (m.role in ('owner','admin')
      or exists (select 1 from codezero_private.laboratory_grants g
        where g.organization_id=p_org and g.user_id=p.id and g.active and g.permission=p_permission
          and (g.team_id is null or g.team_id=p_team)))
 )
$$;
revoke all on function codezero_private.lab_may(uuid,uuid,text) from public, anon;
-- RLS policies evaluate this as the caller, so authenticated needs EXECUTE. It only answers
-- about auth.uid() itself and reveals nothing about other users.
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
 actor_id uuid not null, action text not null check (action in ('submit','review')),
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
 p_org uuid, p_team uuid, p_assignment text, p_expected_revision integer,
 p_request_id text, p_fingerprint text, p_next jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row public.detroid_evaluation_journals; v_prev public.detroid_evaluation_audit;
begin
 if p_org is null or p_team is null or p_assignment is null or p_request_id !~ '^[A-Za-z0-9_-]{1,100}$'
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
 update public.detroid_evaluation_journals
  set revision=revision+1, journal=p_next, updated_at=now()
  where organization_id=p_org and team_id=p_team and assignment_id=p_assignment;
 insert into public.detroid_evaluation_audit(organization_id,team_id,assignment_id,sequence,request_id,actor_id,action,fingerprint)
  values (p_org,p_team,p_assignment,v_row.revision+1,p_request_id,auth.uid(),'review',p_fingerprint);
 return v_row.revision+1;
end $$;
revoke all on function public.detroid_record_evaluation_review(uuid,uuid,text,integer,text,text,jsonb) from public, anon;
grant execute on function public.detroid_record_evaluation_review(uuid,uuid,text,integer,text,text,jsonb) to authenticated;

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

-- Pending before any real migration (BLOCKED):
-- * Writer RPCs for submit, team assignment create/activate/decide/close, and sealing (owner/admin only).
-- * Concurrent-revocation test with two real connections (PGlite is single-connection).
-- * Server must call with the user's JWT (never service_role) so auth.uid() is the actor.
-- * Review by a real DBA before moving anything into supabase/migrations.
