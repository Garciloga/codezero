-- Phase 22. Final transaction-time fence for autonomous editorial scheduling.
-- Connector observations are advisory. They may VETO an internal schedule,
-- but they can never certify that a provider inventory is complete.
-- This SQL makes NO requests to Buffer / Metricool and cannot publish posts.
create or replace function nara.block_editorial_external_collision()
returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_handover nara.marketing_handover_evidence%rowtype;
  v_policy nara.marketing_autonomy_policy%rowtype;
begin
  -- Do not alter manual scheduling of unrelated, non-editorial queue jobs.
  if new.editorial_idea_id is null
     or new.status <> 'scheduled'
     or old.status = 'scheduled' then return new; end if;

  select * into v_exec from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing';
  if not found or v_exec.active_executor<>'backend'
     or v_exec.backend_ready is not true
     or v_exec.cutover_verified_until is null
     or v_exec.cutover_verified_until<=now()
  then raise exception 'nara_publisher_handover_required'; end if;

  select * into v_handover from nara.marketing_handover_evidence h
    where h.id=v_exec.handover_evidence_id
      and h.workspace_id='garciloga-marketing';
  if not found or v_handover.valid_until<=now()
     or v_handover.verified_at<now()-interval '15 minutes'
     or v_handover.conflicting_posts<>0
     or v_handover.week_start is distinct from
        date_trunc('week',new.due_at at time zone 'America/Mexico_City')::date
     or new.provider<>'buffer' or new.channel<>'linkedin'
     or new.account_id is distinct from v_handover.buffer_channel_id
     or new.account_identity is distinct from v_handover.account_identity
  then raise exception 'nara_editorial_handover_scope_mismatch'; end if;

  select * into v_policy from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing';
  if not found or v_policy.enabled is not true
     or v_policy.paid_spend_allowed is not false
     or v_policy.owner_id is distinct from v_handover.owner_id
     or new.authorization_source<>'standing_policy'
     or new.autonomy_policy_revision is distinct from v_policy.revision
     or new.approved_by is distinct from v_policy.owner_id
  then raise exception 'nara_editorial_delegation_invalid'; end if;

  -- Any NEW external information for the same account and target week
  -- after the short-lived handover requires an operator to reconcile anew.
  if exists(
    select 1 from nara.connector_observations o
    where o.workspace_id='garciloga-marketing'
      and o.owner_id=v_handover.owner_id
      and o.account_identity=new.account_identity
      and o.observed_at>v_handover.verified_at
      and o.due_at is not null
      and date_trunc('week',o.due_at at time zone 'America/Mexico_City')::date
           =v_handover.week_start
  ) then raise exception 'nara_external_inventory_changed_after_handover'; end if;

  -- Interpret the latest observation per remote post. A later CANCELLED
  -- supersedes an earlier PENDING. No-match is NOT positive clearance:
  -- the separate handover certificate remains mandatory above.
  if exists (
    with latest as (
      select distinct on (o.provider,o.account_identity,o.external_post_id)
        o.remote_label,o.reported_text,o.due_at
      from nara.connector_observations o
      where o.workspace_id='garciloga-marketing'
        and o.owner_id=v_handover.owner_id
        and o.account_identity=new.account_identity
      order by o.provider,o.account_identity,o.external_post_id,
        o.observed_at desc,o.id desc
    )
    select 1 from latest x
    where x.remote_label <> 'CANCELLED'
      and (
        (x.due_at is not null and
          abs(extract(epoch from (x.due_at-new.due_at)))<=1800)
        or
        (x.reported_text is not null and
         lower(trim(pg_catalog.regexp_replace(x.reported_text,
           '[[:space:]]+',' ','g')))=
         lower(trim(pg_catalog.regexp_replace(new.payload->>'text',
           '[[:space:]]+',' ','g'))))
      )
  ) then raise exception 'nara_external_post_collision'; end if;

  return new;
end $$;

revoke all on function nara.block_editorial_external_collision()
  from public,anon,authenticated;
grant execute on function nara.block_editorial_external_collision()
  to service_role;
drop trigger if exists nara_editorial_external_collision_fence
  on nara.publication_jobs;
create trigger nara_editorial_external_collision_fence
  before update of status on nara.publication_jobs
  for each row execute function nara.block_editorial_external_collision();
