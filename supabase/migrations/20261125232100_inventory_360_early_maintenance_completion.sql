begin;

-- A job can start early. The scheduled time is a planning value, while
-- completion records the real time of the authorized state transition.
-- The separate status/completed_at constraint still requires that timestamp.
alter table public.inventory_maintenance_jobs
  drop constraint inventory_maintenance_jobs_check2,
  add constraint inventory_maintenance_jobs_completion_outcome_check
    check (status <> 'completed' or coalesce(btrim(outcome), '') <> '');

commit;
