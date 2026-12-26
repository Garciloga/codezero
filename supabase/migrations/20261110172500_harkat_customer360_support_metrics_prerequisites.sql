-- Production compatibility: support metrics referenced by Customer 360.
-- QA support schema had these fields; production did not. Only add the two
-- missing columns. No ticket row, status, assignment or user is changed.
-- Production preflight confirmed 0 legacy support tickets before release.
begin;
alter table public.support_tickets
 add column if not exists first_response_at timestamptz;
alter table public.support_tickets
 add column if not exists reopened_count integer not null default 0;
do $$
begin
 if not exists(
  select 1 from pg_constraint where
    conrelid='public.support_tickets'::regclass
    and conname='support_tickets_customer360_reopen_nonnegative'
 ) then
  alter table public.support_tickets add constraint
   support_tickets_customer360_reopen_nonnegative
   check(reopened_count>=0);
 end if;
end $$;
comment on column public.support_tickets.first_response_at is
 'Optional observed first response timestamp, not inferred from ticket creation.';
comment on column public.support_tickets.reopened_count is
 'Forward-only observed reopening count; initialized to zero where missing.';
commit;
