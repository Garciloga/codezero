-- Nara Copilot phase 36: second, independent guard for scheduled editorial jobs.
-- The external collision fence only observes UPDATE OF status. Without this
-- additional guard a same-status UPDATE could move its due_at, replace text,
-- switch accounts, or clear editorial_idea_id without the fence being called.
-- Only the approved transition path may turn an editorial draft into scheduled.
-- This migration cannot enable publishing, activate a handover, or incur spend.

create or replace function nara.guard_scheduled_editorial_mutation()
returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- All editorial jobs must start as drafts and go through the guarded
    -- state transition. A direct INSERT AS scheduled bypassed the status fence.
    if new.status = 'scheduled' and new.editorial_idea_id is not null then
      raise exception 'nara_editorial_direct_schedule_forbidden';
    end if;
    return new;
  end if;

  -- A scheduled editorial job must be unscheduled/revised and re-approved
  -- before its content, target, slot, policy or approval evidence can change.
  -- Catch both a removed editorial_idea_id and a manual job turned editorial.
  -- Harmless operational timestamps (updated_at) are not protected fields.
  if old.status = 'scheduled'
     and new.status = 'scheduled'
     and (old.editorial_idea_id is not null
       or new.editorial_idea_id is not null)
     and row(
       new.workspace_id, new.editorial_idea_id, new.provider, new.channel,
       new.account_id, new.account_identity, new.payload, new.content_hash,
       new.due_at, new.authorization_source, new.autonomy_policy_revision,
       new.revision, new.approved_by, new.approved_revision, new.approved_at
     ) is distinct from row(
       old.workspace_id, old.editorial_idea_id, old.provider, old.channel,
       old.account_id, old.account_identity, old.payload, old.content_hash,
       old.due_at, old.authorization_source, old.autonomy_policy_revision,
       old.revision, old.approved_by, old.approved_revision, old.approved_at
     )
  then
    raise exception 'nara_scheduled_editorial_immutable';
  end if;
  return new;
end $$;

revoke all on function nara.guard_scheduled_editorial_mutation()
  from public, anon, authenticated;
grant execute on function nara.guard_scheduled_editorial_mutation()
  to service_role;

drop trigger if exists nara_editorial_scheduled_mutation_guard
  on nara.publication_jobs;
create trigger nara_editorial_scheduled_mutation_guard
  before insert or update on nara.publication_jobs
  for each row
  execute function nara.guard_scheduled_editorial_mutation();
