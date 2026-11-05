-- Cover tenant-scoped draft FK for immutable payroll concept mappings.
create index if not exists leave_payroll_concept_assignment_draft_idx
 on public.leave_payroll_concept_assignments(tenant_id,draft_id);
