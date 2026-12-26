-- Index tenant-scoped FK to the new effective supervisor for fast identity updates.
create index if not exists leave_manager_reassignment_target_actor_idx
 on public.leave_manager_reassignment_events(tenant_id,to_actor_id);
