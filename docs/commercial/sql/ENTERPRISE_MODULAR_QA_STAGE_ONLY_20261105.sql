-- QA ONLY: isolated staging. NEVER RUN AGAINST PRODUCTION.
-- No internal owner is seeded or granted privileges by this migration.
create table if not exists public.platform_internal_organizations (
 organization_id uuid primary key references public.organizations(id) on delete restrict,
 platform_owner_id uuid not null unique references auth.users(id) on delete restrict,
 internal_key text not null unique check (internal_key='garciloga_platform'),
 enabled boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.platform_internal_organizations enable row level security;
revoke all on public.platform_internal_organizations from public,anon,authenticated;
grant select,insert,update,delete on public.platform_internal_organizations to service_role;

-- REVIEW DRAFT ONLY: DO NOT APPLY AS A PRODUCTION MIGRATION.
-- Enterprise modular quotes: append-only revisions with a version pointer.
--
-- Security model:
-- * No anon/authenticated Data API access; service_role only after a
--   verified server-side organization membership + actor role check.
-- * Every write must atomically lock quote header and compare revision.
-- * Only a platform-owner authorization can approve submitted revisions.
-- * Approval is NOT a Stripe payment nor an entitlement.
-- * Never accept organization_id / actor_id solely from request bodies.
-- * Run on a disposable database after reconciling the target schema.
--
-- The existing public.organizations(id) and auth.users(id) are referenced;
-- confirm constraints/privileges on the real target before migration.
create table if not exists public.enterprise_modular_quotes (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  current_revision integer not null default 1 check (current_revision >= 1),
  current_state text not null default 'draft'
    check(current_state in ('draft','submitted','owner_approved','rejected','expired','superseded')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at > created_at),
  unique(id,organization_id)
);

create index if not exists enterprise_modular_quotes_org_idx
  on public.enterprise_modular_quotes(organization_id,updated_at desc);

create table if not exists public.enterprise_modular_quote_revisions (
  quote_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  foreign key (quote_id,organization_id) references public.enterprise_modular_quotes(id,organization_id) on delete restrict,
  revision integer not null check(revision >= 1),
  state text not null check(state in ('draft','submitted','owner_approved','rejected','expired','superseded')),
  proposal_version text not null,
  request_key uuid not null,
  snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
  request_snapshot jsonb not null check(jsonb_typeof(request_snapshot)='object'),
  quote_snapshot jsonb not null check(jsonb_typeof(quote_snapshot)='object'),
  customer_consent_at timestamptz,
  customer_consent_by uuid references auth.users(id),
  owner_approved_at timestamptz,
  owner_approved_by uuid references auth.users(id),
  decision_reason text check (decision_reason is null or char_length(decision_reason) between 10 and 500),
  actor_id uuid not null references auth.users(id),
  actor_kind text not null check(actor_kind in ('company_manager','platform_owner')),
  event_kind text not null check(event_kind in ('create','revise','submit','approve','reject','expire','supersede')),
  inserted_at timestamptz not null default now(),
  primary key(quote_id,revision),
  unique(quote_id,request_key),
  -- PostgreSQL CHECK accepts UNKNOWN. Require all keys explicitly before
  -- comparing snapshot data so JSON null/missing values cannot bypass checks.
  check (snapshot ? 'quoteId' and snapshot->>'quoteId' is not null
     and snapshot ? 'organizationId' and snapshot->>'organizationId' is not null
     and snapshot ? 'revision' and snapshot->>'revision' is not null
     and snapshot ? 'state' and snapshot->>'state' is not null
     and snapshot ? 'request' and jsonb_typeof(snapshot->'request')='object'
     and snapshot ? 'quote' and jsonb_typeof(snapshot->'quote')='object'),
  check(snapshot->>'quoteId'=quote_id::text),
  check(snapshot->>'organizationId'=organization_id::text),
  check((snapshot->>'revision')::integer=revision),
  check(snapshot->>'state'=state),
  check(snapshot->'request'=request_snapshot),
  check(snapshot->'quote'=quote_snapshot),
  check ((customer_consent_at is null)=(customer_consent_by is null)),
  check ((owner_approved_at is null)=(owner_approved_by is null)),
  check (event_kind <> 'approve' or (state='owner_approved' and owner_approved_at is not null and customer_consent_at is not null)),
  check (event_kind <> 'submit' or (state='submitted' and customer_consent_at is not null)),
  check (event_kind <> 'reject' or (state='rejected' and decision_reason is not null)),
  unique(quote_id,revision,organization_id)
);

create index if not exists enterprise_modular_quote_revisions_org_idx
  on public.enterprise_modular_quote_revisions(organization_id,inserted_at desc);

-- Immutable history: never UPDATE or DELETE revisions, even with service_role.
-- DB owner/superuser can still bypass triggers; this is append-only protection,
-- not cryptographic immutability.
create or replace function public.block_enterprise_quote_revision_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'QUOTE_HISTORY_APPEND_ONLY' using errcode='23514';
end;
$$;
revoke all on function public.block_enterprise_quote_revision_mutation() from public,anon,authenticated;
drop trigger if exists enterprise_quote_revisions_no_mutation on public.enterprise_modular_quote_revisions;
create trigger enterprise_quote_revisions_no_mutation
before update or delete on public.enterprise_modular_quote_revisions
for each row execute function public.block_enterprise_quote_revision_mutation();

alter table public.enterprise_modular_quotes enable row level security;
alter table public.enterprise_modular_quote_revisions enable row level security;
revoke all on public.enterprise_modular_quotes from public,anon,authenticated;
revoke all on public.enterprise_modular_quote_revisions from public,anon,authenticated;
grant select,insert,update on public.enterprise_modular_quotes to service_role;
grant select,insert on public.enterprise_modular_quote_revisions to service_role;
-- No SELECT policies for end users: a trusted server must filter by
-- authenticated actor's verified org and roles before returning DTOs.
-- Important: quote header update and event INSERT must occur in ONE
-- transaction with SELECT ... FOR UPDATE and compare-and-swap revision.
-- Never implement as separate PostgREST requests without a transaction.
-- Production implementation: private controlled RPC / server transaction,
-- with verified actor identity, idempotency and exact JSON quote hash.


-- REVIEW ONLY. DEPENDS ON enterprise_modular_quotes_REVIEW_ONLY.sql.
-- Do NOT apply to production. Test in disposable Supabase sandbox after
-- reconciling the actual existing organization/auth/role schema.
-- RPC is SECURITY INVOKER and executable exclusively by service_role.
-- All writes (header + append-only history) occur in ONE DB transaction.

create or replace function public.enterprise_quote_commit(
 p_org uuid, p_quote uuid, p_request_key uuid, p_actor uuid,
 p_expected_revision integer, p_action text, p_snapshot jsonb
) returns jsonb
language plpgsql security invoker
set search_path = ''
as $enterprise_commit$
declare
 v_header public.enterprise_modular_quotes%rowtype;
 v_prior jsonb;
 v_existing jsonb;
 v_existing_actor uuid;
 v_existing_action text;
 v_now timestamptz := clock_timestamp();
 v_state text := p_snapshot->>'state';
 v_revision integer;
 v_annual bigint;
 v_monthly bigint;
 v_seats integer;
begin
 if p_org is null or p_quote is null or p_actor is null or p_request_key is null
   or p_expected_revision is null or p_expected_revision<0
   or p_action is null or p_action not in ('create','revise','submit','approve','reject','expire','supersede')
   or jsonb_typeof(p_snapshot) is distinct from 'object'
   or jsonb_typeof(p_snapshot->'request') is distinct from 'object'
   or jsonb_typeof(p_snapshot->'quote') is distinct from 'object'
 then raise exception 'QUOTE_INVALID_COMMAND';end if;

 if not exists(select 1 from public.organizations where id=p_org and active)
 then raise exception 'QUOTE_ORGANIZATION_UNAVAILABLE';end if;
 if exists(select 1 from public.platform_internal_organizations where organization_id=p_org and enabled)
 then raise exception 'INTERNAL_ORG_NO_CHARGE';end if;

 -- The caller is a trusted, server-authenticated service_role operation.
 -- DB independently verifies the ACTOR's current identity and authorization.
 if p_action in ('create','revise','submit') then
   if not exists(
     select 1 from public.organization_memberships m
      where m.organization_id=p_org and m.user_id=p_actor and m.active
       and m.role in ('owner','admin')
   ) then raise exception 'QUOTE_COMPANY_MANAGER_REQUIRED';end if;
 else
   if not exists(
     select 1 from public.platform_internal_organizations i
      join public.organization_memberships m
       on m.organization_id=i.organization_id and m.user_id=i.platform_owner_id
      join public.profiles p on p.id=i.platform_owner_id
      where i.platform_owner_id=p_actor and i.enabled
        and m.active and m.role='owner'
        and p.status='active' and p.role='owner'
   ) then raise exception 'QUOTE_PLATFORM_OWNER_REQUIRED';end if;
 end if;

 -- Canonical data shape, cap, amount and cross-tenant guards.
 if p_snapshot->>'quoteId' is distinct from p_quote::text or
    p_snapshot->>'organizationId' is distinct from p_org::text or
    p_snapshot->'quote'->>'currency' is distinct from 'MXN' or
    p_snapshot->'quote'->>'billingInterval' is distinct from 'year' or
    p_snapshot->'quote'->>'proposalVersion' is distinct from 'enterprise-modular-proposal-2026-11-05' or
    p_snapshot->'quote'->>'grantsEntitlements' is distinct from 'false' or
    p_snapshot->'quote'->>'requiresOwnerApproval' is distinct from 'true'
 then raise exception 'QUOTE_SNAPSHOT_INVALID';end if;
 begin
  v_revision := (p_snapshot->>'revision')::integer;
  v_annual := (p_snapshot->'quote'->>'annualPrepayCents')::bigint;
  v_monthly := (p_snapshot->'quote'->>'monthlyPerSeatCents')::bigint;
  v_seats := (p_snapshot->'quote'->>'seats')::integer;
 exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'QUOTE_AMOUNT_INVALID';
 end;
 if v_revision is null or v_seats is null or v_monthly is null or v_annual is null or
    v_seats<5 or v_seats>100000 or
    v_seats is distinct from (p_snapshot->'request'->>'seats')::integer or
    v_monthly<0 or v_monthly>8000 or
    v_annual is distinct from (v_monthly*v_seats*12)
 then raise exception 'QUOTE_AMOUNT_MISMATCH';end if;

 if p_action='create' then
   if p_expected_revision<>0 or v_revision<>1 or v_state<>'draft'
   then raise exception 'QUOTE_INVALID_INITIAL_REVISION';end if;
   if to_timestamp((p_snapshot->>'expiresAtEpochMs')::double precision/1000)<=v_now
      or to_timestamp((p_snapshot->>'expiresAtEpochMs')::double precision/1000)>v_now+interval '15 days'
   then raise exception 'QUOTE_INVALID_EXPIRATION';end if;
   insert into public.enterprise_modular_quotes(
     id,organization_id,created_by,current_revision,current_state,
     expires_at,created_at,updated_at
   ) values (
     p_quote,p_org,p_actor,1,'draft',
     to_timestamp((p_snapshot->>'expiresAtEpochMs')::double precision/1000),
     to_timestamp((p_snapshot->>'createdAtEpochMs')::double precision/1000),
     v_now
   ) on conflict(id) do nothing;
   if not found then
     -- This allows a safe idempotent retry with the same quote and request ID.
     select r.snapshot,r.actor_id,r.event_kind
       into v_existing,v_existing_actor,v_existing_action
       from public.enterprise_modular_quote_revisions r
       where r.quote_id=p_quote and r.organization_id=p_org and r.request_key=p_request_key;
     if found and p_expected_revision=0 and v_existing_actor=p_actor
         and v_existing_action='create'
         and v_existing->'request'=p_snapshot->'request'
         and v_existing->'quote'=p_snapshot->'quote'
     then return v_existing;end if;
     raise exception 'QUOTE_ALREADY_EXISTS';
   end if;
 else
   select * into v_header from public.enterprise_modular_quotes
    where id=p_quote and organization_id=p_org for update;
   if not found then raise exception 'QUOTE_NOT_FOUND';end if;

   -- Repeat requests are safe even if the initial result was lost.
   select r.snapshot,r.actor_id,r.event_kind
     into v_existing,v_existing_actor,v_existing_action
     from public.enterprise_modular_quote_revisions r
     where r.quote_id=p_quote and r.organization_id=p_org and r.request_key=p_request_key;
   if found then
     if v_existing_actor=p_actor and v_existing_action=p_action
       and p_expected_revision=(v_existing->>'revision')::integer-1
       and v_existing->'request'=p_snapshot->'request'
       and v_existing->'quote'=p_snapshot->'quote'
       and (p_action<>'reject' or
            v_existing->>'decisionReason' is not distinct from p_snapshot->>'decisionReason')
     then return v_existing;end if;
     raise exception 'QUOTE_IDEMPOTENCY_CONFLICT';
   end if;
   if v_header.current_revision<>p_expected_revision or
      v_revision<>p_expected_revision+1
   then raise exception 'QUOTE_REVISION_CONFLICT';end if;
   select snapshot into v_prior from public.enterprise_modular_quote_revisions
     where quote_id=p_quote and organization_id=p_org and revision=p_expected_revision;
   if not found then raise exception 'QUOTE_HISTORY_MISSING';end if;

   if p_action<>'expire' and v_now>=v_header.expires_at
   then raise exception 'QUOTE_EXPIRED';end if;
   if p_action<>'revise' and
       (v_prior->'request'<>p_snapshot->'request' or
        v_prior->'quote'<>p_snapshot->'quote')
   then raise exception 'QUOTE_CHANGED_AFTER_CONSENT';end if;

   if p_action='revise' then
     if v_header.current_state<>'draft' or v_state<>'draft'
     then raise exception 'QUOTE_NOT_EDITABLE';end if;
   elsif p_action='submit' then
     if v_header.current_state<>'draft' or v_state<>'submitted'
       or p_snapshot->>'customerConsentBy'<>p_actor::text
       or p_snapshot->>'customerConsentAtEpochMs' is null
     then raise exception 'QUOTE_CONSENT_REQUIRED';end if;
   elsif p_action='approve' then
     if v_header.current_state<>'submitted' or v_state<>'owner_approved'
       or v_prior->>'customerConsentBy' is null
       or v_prior->>'customerConsentAtEpochMs' is null
       or p_snapshot->>'ownerApprovedBy'<>p_actor::text
     then raise exception 'QUOTE_NOT_APPROVABLE';end if;
   elsif p_action='reject' then
     if nullif(btrim(p_snapshot->>'decisionReason'),'') is null or
        char_length(p_snapshot->>'decisionReason') not between 10 and 500
     then raise exception 'QUOTE_REJECTION_REASON_REQUIRED';end if;
     if v_header.current_state<>'submitted' or v_state<>'rejected'
     then raise exception 'QUOTE_NOT_REJECTABLE';end if;
   elsif p_action='expire' then
     if v_now<v_header.expires_at or v_state<>'expired' or
        v_header.current_state in ('expired','superseded')
     then raise exception 'QUOTE_NOT_EXPIRABLE';end if;
   elsif p_action='supersede' then
     if v_header.current_state not in ('submitted','owner_approved')
       or v_state<>'superseded'
     then raise exception 'QUOTE_NOT_SUPERSEDABLE';end if;
   end if;
   update public.enterprise_modular_quotes
      set current_revision=v_revision,current_state=v_state,updated_at=v_now
      where id=p_quote and organization_id=p_org;
 end if;

 insert into public.enterprise_modular_quote_revisions(
   quote_id,organization_id,revision,request_key,state,proposal_version,
   snapshot,request_snapshot,quote_snapshot,
   customer_consent_at,customer_consent_by,owner_approved_at,owner_approved_by,
   actor_id,actor_kind,event_kind,decision_reason
 ) values (
   p_quote,p_org,v_revision,p_request_key,v_state,
   p_snapshot->'quote'->>'proposalVersion',
   p_snapshot,p_snapshot->'request',p_snapshot->'quote',
   case when p_snapshot->>'customerConsentAtEpochMs' is not null
     then to_timestamp((p_snapshot->>'customerConsentAtEpochMs')::double precision/1000) end,
   nullif(p_snapshot->>'customerConsentBy','')::uuid,
   case when p_snapshot->>'ownerApprovedAtEpochMs' is not null
     then to_timestamp((p_snapshot->>'ownerApprovedAtEpochMs')::double precision/1000) end,
   nullif(p_snapshot->>'ownerApprovedBy','')::uuid,
   p_actor,case when p_action in ('create','revise','submit') then 'company_manager' else 'platform_owner' end,
   p_action,
   case when p_action='reject' then p_snapshot->>'decisionReason' else null end
 );
 return p_snapshot;
end;
$enterprise_commit$;

revoke all on function public.enterprise_quote_commit(
 uuid,uuid,uuid,uuid,integer,text,jsonb
) from public,anon,authenticated;
grant execute on function public.enterprise_quote_commit(
 uuid,uuid,uuid,uuid,integer,text,jsonb
) to service_role;

-- Production readiness checklist:
-- 1. Actual isolated migration + SQL-level concurrency tests (2 clients).
-- 2. Verify same-event replay returns prior revision.
-- 3. Verify app computed quote matches approved immutable catalog.
-- 4. Run Supabase security/performance advisors after creating objects.
-- 5. Only then permit explicit sandbox flags; never enable on production.
