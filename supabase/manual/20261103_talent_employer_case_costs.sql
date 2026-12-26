-- Harkat · Costs directly attributable to a single headhunting engagement.
-- No inferred/automatic payroll cost; owner records actual net amounts, voids are audited.
begin;
create table if not exists public.talent_employer_case_costs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.talent_employer_requests(id),
  kind text not null check(kind in ('sourcing','interviews','assessment','provider','advertising','tools','travel','other')),
  description text not null check(length(description) between 8 and 350),
  amount_cents bigint not null check(amount_cents between 1 and 100000000000),
  currency text not null check(currency in ('MXN','USD')),
  incurred_on date not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id),
  constraint talent_employer_cost_void_pair check ((voided_at is null)=(voided_by is null))
);
create index if not exists talent_employer_case_costs_request
  on public.talent_employer_case_costs(request_id,incurred_on desc,created_at desc);
create or replace function public.talent_employer_case_costs_immutable()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
 if row(new.id,new.request_id,new.kind,new.description,new.amount_cents,new.currency,new.incurred_on,new.created_by,new.created_at)
  is distinct from
    row(old.id,old.request_id,old.kind,old.description,old.amount_cents,old.currency,old.incurred_on,old.created_by,old.created_at)
   or old.voided_at is not null or new.voided_at is null or new.voided_by is null then
  raise exception 'TALENT_COST_IMMUTABLE' using errcode='23514';
 end if;
 return new;
end;
$$;
drop trigger if exists talent_employer_case_costs_immutable_trg on public.talent_employer_case_costs;
create trigger talent_employer_case_costs_immutable_trg before update on public.talent_employer_case_costs
 for each row execute function public.talent_employer_case_costs_immutable();
alter table public.talent_employer_case_costs enable row level security;
revoke all on public.talent_employer_case_costs from public,anon,authenticated;
grant select,insert,update on public.talent_employer_case_costs to service_role;
revoke all on function public.talent_employer_case_costs_immutable() from public,anon,authenticated;
grant execute on function public.talent_employer_case_costs_immutable() to service_role;
-- Direct users do not read or modify private cost records. Server checks owner.
commit;