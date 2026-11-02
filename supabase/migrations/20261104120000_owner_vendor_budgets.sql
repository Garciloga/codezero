-- Owner-only supplier budgets: planning values, never an accounting entry or payment.
-- Apply to QA and certify before any production schema change.
create table if not exists public.owner_vendor_budgets(
 id uuid primary key default gen_random_uuid(),
 period text not null check(period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 contract_id uuid not null references public.finops_contracts(id) on delete restrict,
 budget_cents bigint not null check(budget_cents between 0 and 999999999999),
 version integer not null default 1 check(version>=1),
 last_request uuid not null unique,
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(period,contract_id)
);
create index if not exists owner_vendor_budgets_period_idx on public.owner_vendor_budgets(period);
create index if not exists owner_vendor_budgets_contract_idx on public.owner_vendor_budgets(contract_id);
create index if not exists owner_vendor_budgets_creator_idx on public.owner_vendor_budgets(created_by);
create index if not exists owner_vendor_budgets_updater_idx on public.owner_vendor_budgets(updated_by);
alter table public.owner_vendor_budgets enable row level security;
revoke all on table public.owner_vendor_budgets from public,anon,authenticated;
grant select,insert,update on table public.owner_vendor_budgets to service_role;

create or replace function public.owner_set_vendor_budget_v1(
 p_actor uuid,p_request uuid,p_period text,p_contract uuid,p_cents bigint,p_version integer
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_budget public.owner_vendor_budgets;
declare saved_id uuid;
declare saved_version integer;
begin
 if p_actor is null or not exists(
   select 1 from public.profiles
   where id=p_actor and role='owner' and status='active' and deleted_at is null
 ) then raise exception 'FORBIDDEN'; end if;
 if p_request is null or p_contract is null or p_period is null or
    p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or
    p_cents is null or p_cents not between 0 and 999999999999 or
    p_version is null or p_version<0 then
   raise exception 'INVALID_BUDGET';
 end if;
 if not exists(select 1 from public.finops_contracts where id=p_contract) then
   raise exception 'UNKNOWN_CONTRACT';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('owner-budget:'||p_period||':'||p_contract::text,0));
 select * into current_budget from public.owner_vendor_budgets
  where period=p_period and contract_id=p_contract for update;
 if found then
   if current_budget.last_request=p_request then
     if current_budget.budget_cents<>p_cents then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
     return jsonb_build_object('id',current_budget.id,'version',current_budget.version,'replay',true);
   end if;
   if current_budget.version<>p_version then raise exception 'BUDGET_VERSION_CONFLICT';end if;
   update public.owner_vendor_budgets set budget_cents=p_cents,version=version+1,
     updated_by=p_actor,updated_at=now(),last_request=p_request
   where id=current_budget.id returning id,version into saved_id,saved_version;
 else
   if p_version<>0 then raise exception 'BUDGET_VERSION_CONFLICT'; end if;
   insert into public.owner_vendor_budgets(period,contract_id,budget_cents,last_request,created_by,updated_by)
   values(p_period,p_contract,p_cents,p_request,p_actor,p_actor)
   returning id,version into saved_id,saved_version;
 end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 values(p_actor,'owner_vendor_budget_saved','owner_vendor_budget',saved_id::text,
  jsonb_build_object('period',p_period,'contract_id',p_contract,
    'budget_cents',p_cents,'version',saved_version));
 return jsonb_build_object('id',saved_id,'version',saved_version,'replay',false);
end $$;
revoke all on function public.owner_set_vendor_budget_v1(uuid,uuid,text,uuid,bigint,integer)
 from public,anon,authenticated;
grant execute on function public.owner_set_vendor_budget_v1(uuid,uuid,text,uuid,bigint,integer)
 to service_role;
