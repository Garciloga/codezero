-- Phase 18: unattended promotion of weekly ideas to INTERNAL schedule.
-- Fail closed until the backend has a fresh, account/week-specific handover.
-- This RPC never writes to Buffer, Metricool or paid advertising.
create or replace function public.nara_editorial_schedule_safe_week(
  p_actor uuid,p_week_start date
) returns integer
language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_handover nara.marketing_handover_evidence%rowtype;
  v_job record;
  v_internal bigint;
  v_scheduled integer:=0;
begin
  -- The actual server-only service key is not itself sufficient: validate
  -- the active owner, standing delegation and one-executor authority.
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
  ) or p_week_start is distinct from (
    date_trunc('week',now() at time zone 'America/Mexico_City')::date+7
  ) then return 0; end if;

  -- Match the dispatch worker's lock order: executor, policy, then jobs.
  select * into v_exec from nara.marketing_execution_authority e
  where e.workspace_id='garciloga-marketing' for share;
  if not found or v_exec.active_executor<>'backend'
    or v_exec.backend_ready is not true
    or v_exec.cutover_verified_until is null
    or v_exec.cutover_verified_until<=now()
    or v_exec.handover_evidence_id is null
  then return 0; end if;

  select * into v_policy from nara.marketing_autonomy_policy p
  where p.workspace_id='garciloga-marketing' for update;
  if not found or v_policy.owner_id is distinct from p_actor
    or v_policy.enabled is not true
    or v_policy.paid_spend_allowed is not false
    or not ('linkedin'=any(v_policy.allowed_channels))
  then return 0; end if;

  select * into v_handover from nara.marketing_handover_evidence h
  where h.id=v_exec.handover_evidence_id
    and h.workspace_id='garciloga-marketing' for share;
  if not found or v_handover.owner_id is distinct from p_actor
    or v_handover.week_start is distinct from p_week_start
    or v_handover.valid_until<=now()
    or v_handover.verified_at<now()-interval '15 minutes'
    or v_handover.conflicting_posts<>0
    or not v_handover.buffer_pages_complete
    or not v_handover.metricool_account_separation_checked
  then return 0; end if;

  -- The handover confirms coverage for this EXACT LinkedIn / Buffer account.
  -- Instagram, TikTok and unverified Metricool routes remain DRAFT ONLY.
  for v_job in select j.id
    from nara.publication_jobs j
    join nara.editorial_weekly_ideas i on i.id=j.editorial_idea_id
    where j.workspace_id='garciloga-marketing'
      and i.workspace_id=j.workspace_id and i.owner_id=p_actor
      and i.week_start=p_week_start and i.format='text'
      and j.payload->>'text'=i.content_text
      and j.payload->>'locale'=i.locale
      and j.status='draft' and j.attempts=0 and j.proof_id is null
      and j.provider='buffer' and j.channel='linkedin'
      and j.account_id=v_handover.buffer_channel_id
      and j.account_identity=v_handover.account_identity
      and j.due_at>now()+interval '15 minutes'
      and date_trunc('week',j.due_at at time zone 'America/Mexico_City')::date=p_week_start
    order by j.due_at,j.id limit 3
  loop
    select count(*) into v_internal from nara.publication_jobs j
      where j.workspace_id='garciloga-marketing'
        and j.authorization_source='standing_policy'
        and j.status not in ('cancelled','failed')
        and date_trunc('week',j.due_at at time zone 'America/Mexico_City')::date=p_week_start;
    if v_handover.scheduled_external_this_week+v_internal>=3 then exit; end if;
    -- Existing guarded RPC enforces day/week caps, zero-media, zero-spend,
    -- fresh policy revision, owner identity and idempotent state transition.
    if public.nara_queue_autonomous_schedule(v_job.id) then
      v_scheduled:=v_scheduled+1;
    end if;
  end loop;
  return v_scheduled;
end $$;
revoke all on function public.nara_editorial_schedule_safe_week(uuid,date)
  from public,anon,authenticated;
grant execute on function public.nara_editorial_schedule_safe_week(uuid,date)
  to service_role;
