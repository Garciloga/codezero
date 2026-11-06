-- Cover the multi-tenant relations identified by Supabase's QA performance advisor.
-- No public grants or RLS changes; this is index-only.
create index if not exists leave_holiday_tenant_idx
  on public.holiday_calendars(tenant_id,country_code,region_code);
create index if not exists leave_buckets_policy_only_idx
  on public.employee_accrual_buckets(policy_id);
create index if not exists leave_buckets_tenant_policy_idx
  on public.employee_accrual_buckets(tenant_id,policy_id,employee_id);
create index if not exists leave_journals_tenant_policy_idx
  on public.leave_journals(tenant_id,policy_id);
create index if not exists leave_ledger_bucket_owner_idx
  on public.leave_ledger_entries(tenant_id,employee_id,policy_id,bucket_id);
create index if not exists leave_ledger_by_bucket_idx
  on public.leave_ledger_entries(bucket_id,effective_date,id);
create index if not exists leave_ledger_by_request_idx
  on public.leave_ledger_entries(leave_request_id,transaction_type) where leave_request_id is not null;
create index if not exists leave_ledger_policy_fk_idx
  on public.leave_ledger_entries(policy_id);
create index if not exists leave_ledger_request_owner_idx
  on public.leave_ledger_entries(tenant_id,employee_id,policy_id,leave_request_id)
  where leave_request_id is not null;
create index if not exists leave_commands_employee_fk_idx
  on public.leave_request_commands(tenant_id,employee_id);
create index if not exists leave_request_delegate_idx
  on public.leave_requests(tenant_id,delegate_employee_id)
  where delegate_employee_id is not null;
create index if not exists leave_request_policy_fk_idx
  on public.leave_requests(tenant_id,policy_id);
create index if not exists leave_request_policy_only_idx
  on public.leave_requests(policy_id);
