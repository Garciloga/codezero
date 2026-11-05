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
