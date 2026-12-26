-- Harkat Customer 360: owner-only contact roles and post-sale follow-ups.
-- No billing, subscription or organization membership is mutated by this migration.
begin;

alter table public.crm_contacts add column if not exists job_title text;
alter table public.crm_contacts add column if not exists relationship_roles text[] not null default '{}'::text[];

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname='crm_contacts_relationship_roles_valid'
      and conrelid='public.crm_contacts'::regclass
  ) then
    alter table public.crm_contacts add constraint crm_contacts_relationship_roles_valid
      check (
        relationship_roles <@ array['primary','champion','decision_maker','billing','technical','administrator']::text[]
        and array_position(relationship_roles,null) is null
        and cardinality(relationship_roles) <= 6
      );
  end if;
  if not exists (
    select 1 from pg_constraint where conname='crm_contacts_job_title_length'
      and conrelid='public.crm_contacts'::regclass
  ) then
    alter table public.crm_contacts add constraint crm_contacts_job_title_length
      check (job_title is null or length(job_title)<=120);
  end if;
end $$;

create table if not exists public.crm_customer_tasks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.crm_accounts(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 250),
  due_on date,
  status text not null default 'open' check (status in ('open','done')),
  created_by uuid references public.profiles(id) on delete set null,
  completed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint crm_customer_task_completion_consistency check (
    (status='open' and completed_at is null and completed_by is null)
    or (status='done' and completed_at is not null)
  )
);
create index if not exists crm_customer_tasks_account_open_idx
  on public.crm_customer_tasks(account_id, status, due_on, created_at desc);

alter table public.crm_customer_tasks enable row level security;
revoke all on public.crm_customer_tasks from public, anon, authenticated;
grant select, insert, update on public.crm_customer_tasks to service_role;

comment on table public.crm_customer_tasks is
  'Private owner-managed customer-success actions. No Stripe charges or subscription mutations.';

commit;
