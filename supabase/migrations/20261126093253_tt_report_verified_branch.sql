-- Filter the organization report before PostgREST counts or limits its rows.
-- The route authorizes the administrator before calling this service-only function.
create function public.tt_report_verified_branch(
  p_organization uuid,
  p_branch uuid,
  p_from date,
  p_to date
) returns setof public.tt_calculated_timecards
language sql stable security invoker
as $$
  select card.*
  from public.tt_calculated_timecards as card
  where card.organization_id = p_organization
    and card.work_date_local between p_from and p_to
    and p_to - p_from between 0 and 61
    and exists (
      select 1
      from public.tt_time_punches_raw as punch
      join public.tt_presence_shield_evidence as evidence
        on evidence.organization_id = punch.organization_id
       and evidence.employee_id = punch.employee_id
       and evidence.client_punch_id = punch.client_punch_id
       and evidence.recorded_at_utc = punch.recorded_at_utc
      where punch.organization_id = card.organization_id
        and punch.employee_id = card.employee_id
        and punch.work_session_id = card.work_session_id
        and punch.punch_type = 'CLOCK_IN'
        and punch.verdict = 'ACCEPTED'
        and punch.source in ('DEVICE', 'KIOSK')
        and not punch.is_offline_sync
        and evidence.result = 'VERIFIED'
        and evidence.branch_id = p_branch
        and not exists (
          select 1 from public.tt_time_punches_raw as other
          where other.organization_id = punch.organization_id
            and other.employee_id = punch.employee_id
            and other.work_session_id = punch.work_session_id
            and other.punch_type = 'CLOCK_IN'
            and other.verdict = 'ACCEPTED'
            and other.source in ('DEVICE', 'KIOSK')
            and other.id <> punch.id
        )
    )
$$;

revoke all on function public.tt_report_verified_branch(uuid, uuid, date, date) from public, anon, authenticated;
grant execute on function public.tt_report_verified_branch(uuid, uuid, date, date) to service_role;
