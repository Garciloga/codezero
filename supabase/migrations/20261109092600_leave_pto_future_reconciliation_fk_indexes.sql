-- Index all new multi-tenant foreign keys reported by Supabase QA performance advisor.
-- No policy, role, state or payroll changes.
create index if not exists leave_future_events_actor_fk_idx
 on public.leave_future_reservation_events(tenant_id,actor_id);
create index if not exists leave_future_converted_request_fk_idx
 on public.leave_future_reservations(tenant_id,converted_request_id)
 where converted_request_id is not null;
create index if not exists leave_future_policy_fk_idx
 on public.leave_future_reservations(tenant_id,policy_id);
create index if not exists leave_future_requestor_fk_idx
 on public.leave_future_reservations(tenant_id,requested_by_actor_id);
create index if not exists leave_reconcile_actor_fk_idx
 on public.leave_shift_reconciliation_runs(tenant_id,created_by_actor_id);
create index if not exists leave_reconcile_employee_fk_idx
 on public.leave_shift_reconciliation_runs(tenant_id,employee_id);
