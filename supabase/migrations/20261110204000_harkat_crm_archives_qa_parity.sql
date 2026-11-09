-- QA parity for the existing canonical Harkat prospect archive ledger.
-- Schema copied from production metadata on 2026-11-09; no rows are copied.
-- On production this is a no-op because the existing canonical table is retained.
begin;
create table if not exists public.crm_outbound_account_archives (
 account_id uuid primary key references public.crm_accounts(id) on delete cascade,
 archived_by uuid not null references public.profiles(id),
 archived_at timestamptz not null default now()
);
alter table public.crm_outbound_account_archives enable row level security;
revoke all on public.crm_outbound_account_archives from public,anon,authenticated;
grant select,insert,update,delete on public.crm_outbound_account_archives to service_role;
comment on table public.crm_outbound_account_archives is
 'Canonical archived CRM accounts; excluded from outbound prospecting. Schema-only QA parity, never inferred from a CRM stage.';
commit;
