-- GARCILOGA BILLING ONLY. DRAFT SQL, NOT AN APPLIED MIGRATION.
-- PostgreSQL 15+/Supabase compatible; to be executed only in a disposable isolated DB
-- after a security review and PostgreSQL transaction/role tests.
-- No changes to existing tables or functions.

begin;

create table public.billing_seat_reduction_intents (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 seat_order_id uuid not null references public.company_seat_orders(id),
 requested_by uuid not null references public.profiles(id),
 stripe_subscription_id text not null check(stripe_subscription_id ~ '^sub_[A-Za-z0-9_]+$'),
 plan_name text not null check(plan_name in ('starter','pro')),
 current_seats integer not null check(current_seats between 5 and 100000),
 target_seats integer not null check(target_seats between 5 and 100000),
 occupied_at_request integer not null check(occupied_at_request >= 0),
 effective_at timestamptz not null,
 status text not null default 'pending'
   check(status in ('pending','processing','scheduled','needs_reconciliation','applied','cancelled')),
 claim_token uuid unique,
 schedule_id text,
 attempt_count integer not null default 0 check(attempt_count between 0 and 100),
 last_error_code text check(last_error_code is null or length(last_error_code)<=80),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(target_seats < current_seats),
 check(occupied_at_request <= target_seats)
);

-- Never queue two competing reductions on the same live subscription.
create unique index billing_one_unresolved_reduction
 on public.billing_seat_reduction_intents(organization_id,stripe_subscription_id)
 where status in ('pending','processing','scheduled','needs_reconciliation');

create index billing_reduction_queue
 on public.billing_seat_reduction_intents(status,created_at)
 where status='pending';

alter table public.billing_seat_reduction_intents enable row level security;
revoke all on public.billing_seat_reduction_intents from public,anon,authenticated;
grant select,insert,update on public.billing_seat_reduction_intents to service_role;

-- Minimal event receipt ledger. No customer PII or raw Stripe payloads.
create table public.billing_seat_reduction_receipts (
 stripe_event_id text primary key check(length(stripe_event_id) between 8 and 200),
 intent_id uuid not null references public.billing_seat_reduction_intents(id),
 stripe_subscription_id text not null,
 -- An invoice may settle at most one reduction across ALL organizations.
 -- Event IDs alone are insufficient: Stripe may re-send with a different event ID.
 invoice_id text not null unique check(invoice_id ~ '^in_[A-Za-z0-9_]+$'),
 recorded_at timestamptz not null default now()
);
alter table public.billing_seat_reduction_receipts enable row level security;
revoke all on public.billing_seat_reduction_receipts from public,anon,authenticated;
grant select,insert on public.billing_seat_reduction_receipts to service_role;

-- The trusted Billing server must authenticate the actual caller and retrieve
-- customer, Stripe price, latest invoice, and phase facts directly from Stripe TEST
-- before submitting a request. The RPC independently verifies local ownership.
create function public.billing_enqueue_seat_reduction(
 p_id uuid,
 p_org uuid,
 p_actor uuid,
 p_subscription text,
 p_current integer,
 p_target integer,
 p_effective timestamptz
) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
 v_order public.company_seat_orders;
 v_contract public.organization_contracts;
 v_old public.billing_seat_reduction_intents;
 v_used integer;
begin
 if p_id is null or p_org is null or p_actor is null or
    p_subscription is null or p_subscription !~ '^sub_[A-Za-z0-9_]+$' or
    p_current is null or p_target is null or p_current<=p_target or
    p_target<5 or p_current>100000 or p_effective is null or p_effective<=now() then
  raise exception 'INVALID_REDUCTION_INTENT';
 end if;

 -- The existing sync_company_seat_subscription RPC locks the seat order
 -- BEFORE the organization. Match that order to avoid cross-RPC deadlocks.
 select * into v_order from public.company_seat_orders
  where organization_id=p_org and stripe_subscription_id=p_subscription for update;
 if v_order.id is null then raise exception 'REDUCTION_NOT_AUTHORIZED'; end if;

 -- Invitation and membership mutations serialize on the organization row.
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE'; end if;
 if v_order.id is null or v_order.requester_id<>p_actor or
    v_order.status<>'active' or
    not exists(select 1 from public.profiles where id=p_actor and status='active') or
    not exists(select 1 from public.organization_memberships
      where organization_id=p_org and user_id=p_actor and role='owner' and active)
 then raise exception 'REDUCTION_NOT_AUTHORIZED'; end if;

 select * into v_old from public.billing_seat_reduction_intents where id=p_id for update;
 if v_old.id is not null then
  if v_old.organization_id<>p_org or v_old.seat_order_id<>v_order.id or
     v_old.requested_by<>p_actor or v_old.stripe_subscription_id<>p_subscription or
     v_old.current_seats<>p_current or v_old.target_seats<>p_target or
     v_old.effective_at<>p_effective then
   raise exception 'REDUCTION_REQUEST_REPLAY_MISMATCH';
  end if;
  return v_old.id;
 end if;

 select * into v_contract from public.organization_contracts
  where organization_id=p_org for update;
 if v_contract.organization_id is null or not v_contract.active or
    v_contract.valid_until<=now() or v_contract.reference<>p_subscription or
    v_contract.plan_name not in ('starter','pro') or
    v_contract.plan_name<>v_order.plan_name or
    v_contract.seat_limit<>p_current or v_order.requested_seats<>p_current
 then raise exception 'REDUCTION_CONTRACT_CHANGED'; end if;

 v_used=public.company_seat_usage(p_org);
 if v_used>p_target then raise exception 'REDUCTION_BELOW_RESERVED_SEATS'; end if;

 insert into public.billing_seat_reduction_intents(
  id,organization_id,seat_order_id,requested_by,stripe_subscription_id,
  plan_name,current_seats,target_seats,occupied_at_request,effective_at)
 values(p_id,p_org,v_order.id,p_actor,p_subscription,v_order.plan_name,
        p_current,p_target,v_used,p_effective);
 return p_id;
end $$;
revoke all on function public.billing_enqueue_seat_reduction(uuid,uuid,uuid,text,integer,integer,timestamptz)
 from public,anon,authenticated;
grant execute on function public.billing_enqueue_seat_reduction(uuid,uuid,uuid,text,integer,integer,timestamptz)
 to service_role;

-- Exactly one worker gets a claim. Before ANY external Stripe operation,
-- recheck actual occupancy including reserved invitations and the paid contract.
-- Keep organization lock order consistent with other workspace mutations.
-- This does NOT prevent new invitations created AFTER the transaction commits:
-- the external scheduler must recheck immediately and reconcile at renewal.
create function public.billing_claim_seat_reduction(p_id uuid,p_claim_token uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 v_id uuid;
 v_org uuid;
 v_order_id uuid;
 v_intent public.billing_seat_reduction_intents;
 v_used integer;
 v_reason text;
begin
 if p_id is null or p_claim_token is null then raise exception 'INVALID_CLAIM'; end if;
 select organization_id,seat_order_id into v_org,v_order_id from public.billing_seat_reduction_intents
  where id=p_id and status='pending' and claim_token is null;
 if v_org is null or v_order_id is null then return false; end if;

 -- Serialize with sync_company_seat_subscription: ORDER -> ORG -> INTENT.
 -- The initial lookup is not trusted until checked again after all locks.
 perform 1 from public.company_seat_orders where id=v_order_id for update;
 if not found then return false; end if;
 perform 1 from public.organizations where id=v_org and active for update;
 if not found then return false; end if;

 select * into v_intent from public.billing_seat_reduction_intents
  where id=p_id for update;
 if v_intent.id is null or v_intent.status<>'pending' or
    v_intent.claim_token is not null or v_intent.organization_id<>v_org or
    v_intent.seat_order_id<>v_order_id
 then return false; end if;

 v_used=public.company_seat_usage(v_org);
 if v_intent.effective_at<=now() then
  v_reason='RENEWAL_DEADLINE_PASSED';
 elsif v_used>v_intent.target_seats then
  v_reason='RESERVATIONS_EXCEED_TARGET';
 elsif not exists(
   select 1 from public.organization_contracts c
   join public.company_seat_orders o on o.id=v_intent.seat_order_id
   join public.profiles p on p.id=v_intent.requested_by and p.status='active'
   join public.organization_memberships m on m.organization_id=v_org
    and m.user_id=v_intent.requested_by and m.active and m.role='owner'
   where c.organization_id=v_org and c.active and c.valid_until>now()
    and c.reference=v_intent.stripe_subscription_id
    and c.seat_limit=v_intent.current_seats
    and c.plan_name=v_intent.plan_name
    and o.organization_id=v_org and o.status='active'
    and o.requester_id=v_intent.requested_by
    and o.stripe_subscription_id=v_intent.stripe_subscription_id
    and o.plan_name=v_intent.plan_name
    and o.requested_seats=v_intent.current_seats
 ) then
  v_reason='CONTRACT_REVALIDATION_REQUIRED';
 end if;

 if v_reason is not null then
  update public.billing_seat_reduction_intents
   set status='needs_reconciliation',last_error_code=v_reason,updated_at=now()
   where id=p_id and status='pending';
  return false;
 end if;

 update public.billing_seat_reduction_intents
  set status='processing',claim_token=p_claim_token,attempt_count=attempt_count+1,updated_at=now()
  where id=p_id and status='pending' and claim_token is null
  returning id into v_id;
 return v_id is not null;
end $$;
revoke all on function public.billing_claim_seat_reduction(uuid,uuid) from public,anon,authenticated;
grant execute on function public.billing_claim_seat_reduction(uuid,uuid) to service_role;

-- The caller MUST independently verify the Stripe TEST schedule before
-- signaling success. Recheck organization capacity AFTER that external call:
-- the first claim lock was released while Stripe was being contacted.
-- If usage changed, preserve the confirmed schedule ID for manual rollback
-- or reconciliation; never falsely mark this reduction safe or auto-retry.
create function public.billing_finish_seat_reduction(
 p_id uuid,p_claim_token uuid,p_schedule_id text,p_confirmed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 v_id uuid;
 v_org uuid;
 v_order_id uuid;
 v_intent public.billing_seat_reduction_intents;
 v_reason text;
begin
 if p_id is null or p_claim_token is null or p_confirmed is null then raise exception 'INVALID_FINISH'; end if;
 -- Preserve a known provider schedule even when readback is inconclusive.
 -- Never call an unknown result "scheduled"; reconciliation is mandatory.
 if (p_schedule_id is not null and p_schedule_id !~ '^sub_sched_[A-Za-z0-9_]+$') or
    (p_confirmed and p_schedule_id is null)
 then raise exception 'INVALID_STRIPE_SCHEDULE'; end if;

 select organization_id,seat_order_id into v_org,v_order_id
  from public.billing_seat_reduction_intents
  where id=p_id and status='processing' and claim_token=p_claim_token;
 if v_org is null or v_order_id is null then return false; end if;

 -- The Stripe call happened outside this transaction. Serialize with any
 -- concurrent subscription update using the same ORDER -> ORG -> INTENT locks.
 perform 1 from public.company_seat_orders where id=v_order_id for update;
 if not found then return false; end if;
 perform 1 from public.organizations where id=v_org for update;
 if not found then return false; end if;
 select * into v_intent from public.billing_seat_reduction_intents
  where id=p_id for update;
 if v_intent.id is null or v_intent.organization_id<>v_org or
    v_intent.seat_order_id<>v_order_id or
    v_intent.status<>'processing' or v_intent.claim_token<>p_claim_token
 then return false; end if;

 if p_confirmed then
  if v_intent.effective_at<=now() then
   v_reason='RENEWAL_DEADLINE_PASSED';
  elsif not exists(select 1 from public.organizations where id=v_org and active) then
   v_reason='ORGANIZATION_DISABLED_AFTER_STRIPE';
  elsif public.company_seat_usage(v_org)>v_intent.target_seats then
   v_reason='RESERVATIONS_CHANGED_AFTER_STRIPE';
  elsif not exists(
    select 1 from public.organization_contracts c
    join public.company_seat_orders o on o.id=v_intent.seat_order_id
    join public.profiles p on p.id=v_intent.requested_by and p.status='active'
    join public.organization_memberships m on m.organization_id=v_org
      and m.user_id=v_intent.requested_by and m.active and m.role='owner'
    where c.organization_id=v_org and c.active and c.valid_until>now()
      and c.reference=v_intent.stripe_subscription_id
      and c.seat_limit=v_intent.current_seats and c.plan_name=v_intent.plan_name
      and o.organization_id=v_org and o.requester_id=v_intent.requested_by
      and o.status='active' and o.plan_name=v_intent.plan_name
      and o.stripe_subscription_id=v_intent.stripe_subscription_id
      and o.requested_seats=v_intent.current_seats
  ) then
   v_reason='CONTRACT_CHANGED_AFTER_STRIPE';
  end if;
 end if;

 update public.billing_seat_reduction_intents
  set status=case when p_confirmed and v_reason is null then 'scheduled' else 'needs_reconciliation' end,
      schedule_id=coalesce(p_schedule_id,schedule_id),
      last_error_code=case when p_confirmed then v_reason else 'STRIPE_OUTCOME_UNKNOWN' end,
      updated_at=now()
  where id=p_id and status='processing' and claim_token=p_claim_token
  returning id into v_id;
 return v_id is not null;
end $$;
revoke all on function public.billing_finish_seat_reduction(uuid,uuid,text,boolean)
 from public,anon,authenticated;
grant execute on function public.billing_finish_seat_reduction(uuid,uuid,text,boolean) to service_role;

-- This is a receipt of the caller's separately-verified provider event, NOT
-- a payment validator. Caller must check Stripe signature and retrieve invoice,
-- subscription, customer, exact Price ID, amount, status, and period FIRST.
create function public.billing_record_seat_renewal(
 p_intent uuid,p_stripe_event_id text,p_subscription text,p_schedule text,p_invoice text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 v_intent public.billing_seat_reduction_intents;
 v_receipt public.billing_seat_reduction_receipts;
 v_org uuid;
 v_order_id uuid;
begin
 if p_stripe_event_id is null or p_stripe_event_id !~ '^evt_[A-Za-z0-9_]+$' or
    p_subscription is null or p_schedule is null or
    p_invoice is null or p_invoice !~ '^in_[A-Za-z0-9_]+$'
 then raise exception 'INVALID_RENEWAL_RECEIPT'; end if;

 -- Respect the existing seat synchronizer's lock order: ORDER -> ORG -> INTENT.
 -- First locate without locking, then lock both parent rows before the intent.
 select organization_id,seat_order_id into v_org,v_order_id
  from public.billing_seat_reduction_intents where id=p_intent;
 if v_org is null or v_order_id is null then raise exception 'RENEWAL_RECEIPT_MISMATCH'; end if;
 perform 1 from public.company_seat_orders where id=v_order_id for update;
 if not found then raise exception 'SEAT_ORDER_CHANGED'; end if;
 perform 1 from public.organizations where id=v_org for update;
 if not found then raise exception 'RENEWAL_RECEIPT_MISMATCH'; end if;

 select * into v_intent from public.billing_seat_reduction_intents where id=p_intent for update;
 if v_intent.id is null or v_intent.organization_id<>v_org or
    v_intent.seat_order_id<>v_order_id or
    v_intent.stripe_subscription_id<>p_subscription or
    v_intent.schedule_id is distinct from p_schedule or
    v_intent.status not in ('scheduled','applied')
 then raise exception 'RENEWAL_RECEIPT_MISMATCH'; end if;

 -- Exact duplicates remain idempotent even after a customer cancels or
 -- contract coverage expires. Never re-apply a previously recorded payment.
 select * into v_receipt from public.billing_seat_reduction_receipts
  where stripe_event_id=p_stripe_event_id;
 if v_receipt.stripe_event_id is not null then
  if v_receipt.intent_id<>p_intent or v_receipt.stripe_subscription_id<>p_subscription or
     v_receipt.invoice_id<>p_invoice then raise exception 'RECEIPT_REPLAY_MISMATCH'; end if;
  return false;
 end if;
 if v_intent.status='applied' then
  -- Stripe may issue a different event ID for the SAME invoice.
  if exists(select 1 from public.billing_seat_reduction_receipts
    where intent_id=p_intent and stripe_subscription_id=p_subscription
      and invoice_id=p_invoice) then return false; end if;
  raise exception 'RENEWAL_ALREADY_APPLIED';
 end if;

 -- A current-period invoice must not discharge a future-dated reduction.
 -- The validated Stripe invoice period is checked separately by Billing.
 if now()<v_intent.effective_at then raise exception 'RENEWAL_NOT_DUE'; end if;

 -- Idempotent replays above remain safe even after organization deactivation.
 -- New receipts must not change Billing orders for a disabled company.
 -- The organization row remains locked (ORDER -> ORG -> INTENT).
 if not exists(select 1 from public.organizations where id=v_org and active)
 then raise exception 'RENEWAL_ORGANIZATION_INACTIVE'; end if;

 -- No new applied receipt before the company contract reflects verified
 -- paid renewal capacity and the paid coverage extends beyond this moment.
 if not exists(select 1 from public.organization_contracts
  where organization_id=v_intent.organization_id and reference=p_subscription
    and active and seat_limit=v_intent.target_seats
    and plan_name=v_intent.plan_name
    and valid_until>now() and valid_until>v_intent.effective_at)
 then raise exception 'CONTRACT_NOT_SYNCED'; end if;

 -- Serialize with invitations/memberships via the organization row lock
 -- already taken above. A sixth accepted OR reserved seat after Stripe
 -- payment must fail closed instead of silently applying a five-seat receipt.
 -- The caller must reconcile provider-paid capacity before any entitlement
 -- or seat-order change; do not overwrite legitimate occupied seats.
 if public.company_seat_usage(v_org)>v_intent.target_seats
 then raise exception 'RENEWAL_CAPACITY_EXCEEDED'; end if;

 -- The existing seat order is owned by Billing. Align it with the paid
 -- contract IN THE SAME TRANSACTION as the first verified receipt.
 -- A concurrent upgrade or a changed owner/plan must not be overwritten.
 update public.company_seat_orders
 set requested_seats=v_intent.target_seats,updated_at=now()
 where id=v_intent.seat_order_id
   and organization_id=v_intent.organization_id
   and stripe_subscription_id=p_subscription
   and requester_id=v_intent.requested_by
   and plan_name=v_intent.plan_name and status='active'
   and requested_seats=v_intent.current_seats;
 if not found then raise exception 'SEAT_ORDER_CHANGED'; end if;

 insert into public.billing_seat_reduction_receipts(stripe_event_id,intent_id,stripe_subscription_id,invoice_id)
 values(p_stripe_event_id,p_intent,p_subscription,p_invoice);
 update public.billing_seat_reduction_intents set status='applied',updated_at=now() where id=p_intent;
 return true;
end $$;
revoke all on function public.billing_record_seat_renewal(uuid,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.billing_record_seat_renewal(uuid,text,text,text,text)
 to service_role;


-- Read-only capacity contract for the Identity/HR integration owner.
-- It is NOT wired to invitation or membership mutations in this Billing branch.
-- Consumers must hold the normal organization lock when enforcing the result.
-- On missing/inactive contract return NULL and fail closed; unresolved Stripe
-- schedules reserve capacity until independently reconciled and cancelled.
create function public.billing_future_seat_capacity(p_org uuid)
returns integer language sql stable security invoker set search_path='' as $$
 select least(c.seat_limit,coalesce((
   select min(i.target_seats)
   from public.billing_seat_reduction_intents i
   where i.organization_id=c.organization_id
     and i.status in ('pending','processing','scheduled','needs_reconciliation')
 ),c.seat_limit))
 from public.organization_contracts c
 join public.organizations o on o.id=c.organization_id and o.active
 where c.organization_id=p_org and c.active and c.valid_until>now()
$$;
revoke all on function public.billing_future_seat_capacity(uuid) from public,anon,authenticated;
grant execute on function public.billing_future_seat_capacity(uuid) to service_role;


-- Manual, trusted-backend-only transition AFTER independently verifying
-- Stripe TEST schedule cancellation/release and unchanged paid capacity.
-- This SQL cannot verify external payment or Stripe state by itself.
-- The server must require status=released and Stripe released_subscription
-- equal to the original subscription, then call the pure evidence verifier
-- on fresh data and bind the organization/order intent to database state.
-- Stripe canceling an active schedule can also cancel its subscription.
-- Never call from a browser, HR event, or an automatic retry.
create function public.billing_release_reconciled_seat_reduction(
 p_intent uuid,p_subscription text,p_schedule text,p_customer text,p_verified_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 v_org uuid;
 v_order_id uuid;
 v_intent public.billing_seat_reduction_intents;
 v_order public.company_seat_orders;
begin
 if p_intent is null or p_subscription is null or p_schedule is null or
    p_customer is null or p_verified_at is null or
    p_subscription !~ '^sub_[A-Za-z0-9_]+$' or
    p_schedule !~ '^sub_sched_[A-Za-z0-9_]+$' or
    p_customer !~ '^cus_[A-Za-z0-9_]+$' or
    abs(extract(epoch from (now()-p_verified_at)))>120
 then raise exception 'RECONCILIATION_EVIDENCE_STALE'; end if;

 select organization_id,seat_order_id into v_org,v_order_id
  from public.billing_seat_reduction_intents where id=p_intent;
 if v_org is null or v_order_id is null then raise exception 'RECONCILIATION_INTENT_UNKNOWN'; end if;

 -- Keep identical ORDER -> ORGANIZATION -> INTENT lock order to the
 -- company's paid subscription synchronizer and Billing receipt flow.
 select * into v_order from public.company_seat_orders where id=v_order_id for update;
 if v_order.id is null then raise exception 'RECONCILIATION_ORDER_CHANGED'; end if;
 perform 1 from public.organizations where id=v_org and active for update;
 if not found then raise exception 'RECONCILIATION_ORGANIZATION_INACTIVE'; end if;
 select * into v_intent from public.billing_seat_reduction_intents
  where id=p_intent for update;

 if v_intent.id is null or v_intent.organization_id<>v_org or
    v_intent.seat_order_id<>v_order_id or
    v_intent.stripe_subscription_id<>p_subscription or
    v_intent.schedule_id is distinct from p_schedule or
    v_order.organization_id is distinct from v_org or
    v_order.stripe_subscription_id is distinct from p_subscription or
    v_order.stripe_customer_id is distinct from p_customer or
    v_order.requester_id<>v_intent.requested_by or
    v_order.plan_name<>v_intent.plan_name
 then raise exception 'RECONCILIATION_OWNER_MISMATCH'; end if;

 if v_intent.status='cancelled' then return false; end if;
 if v_intent.status not in ('scheduled','needs_reconciliation') or
    v_intent.effective_at<=now() or v_intent.target_seats>=v_intent.current_seats or
    v_order.status<>'active' or
    v_order.requested_seats<>v_intent.current_seats
 then raise exception 'RECONCILIATION_NOT_ELIGIBLE'; end if;

 if not exists(select 1 from public.organization_contracts c
    where c.organization_id=v_org and c.reference=p_subscription and c.active
      and c.seat_limit=v_intent.current_seats and c.plan_name=v_intent.plan_name
      and c.valid_until>now()) or
    public.company_seat_usage(v_org)>v_intent.current_seats
 then raise exception 'RECONCILIATION_CONTRACT_CHANGED'; end if;

 update public.billing_seat_reduction_intents
  set status='cancelled',last_error_code='SCHEDULE_VERIFIED_RELEASED',updated_at=now()
  where id=p_intent and status in ('scheduled','needs_reconciliation');
 return true;
end $$;
revoke all on function public.billing_release_reconciled_seat_reduction(uuid,text,text,text,timestamptz)
 from public,anon,authenticated;
grant execute on function public.billing_release_reconciled_seat_reduction(uuid,text,text,text,timestamptz)
 to service_role;

commit;
