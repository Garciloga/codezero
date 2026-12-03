-- Keep the accepted entry and its initial session state in the same transaction.
create function public.tt_record_clock_in(
  p_punch jsonb,
  p_work_date date,
  p_shift uuid,
  p_period uuid,
  p_provisional boolean
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_punch public.tt_time_punches_raw;
  v_session uuid;
begin
  v_punch := pg_catalog.jsonb_populate_record(null::public.tt_time_punches_raw, p_punch);
  if v_punch.punch_type is distinct from 'CLOCK_IN'::public.tt_punch_type
     or v_punch.verdict is distinct from 'ACCEPTED'
     or v_punch.source is null or v_punch.source not in ('DEVICE','KIOSK')
     or p_work_date is null or p_provisional is null then
    raise exception 'INVALID_CLOCK_IN' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.tt_time_punches_raw as raw
    where raw.organization_id = v_punch.organization_id and raw.employee_id = v_punch.employee_id
      and raw.client_punch_id = v_punch.client_punch_id
  ) then
    raise exception 'CLOCK_IN_ALREADY_RECORDED' using errcode = '23505';
  end if;

  insert into public.tt_work_sessions (
    organization_id, employee_id, scheduled_shift_id, period_id, state, work_date_local,
    clock_in_utc, current_segment_start_utc, current_project_id, last_punch_at_utc, requires_review
  ) values (
    v_punch.organization_id, v_punch.employee_id, p_shift, p_period, 'WORKING', p_work_date,
    v_punch.recorded_at_utc, v_punch.recorded_at_utc, v_punch.project_id, v_punch.recorded_at_utc,
    p_provisional or cardinality(v_punch.flags) > 0 or v_punch.signature_matches is false
  ) returning id into v_session;

  insert into public.tt_time_punches_raw (
    organization_id, employee_id, work_session_id, client_punch_id, punch_type, break_kind, break_code,
    recorded_at_utc, true_time_estimate_utc, timezone_offset_minutes, iana_timezone, latitude, longitude,
    accuracy_meters, wifi_bssid, ip_address, is_offline_sync, monotonic_uptime_ms, device_boot_id, device_id,
    device_signature_hash, payload_sha256, signature_matches, is_mock_location, is_jailbroken, biometric_ref,
    liveness_score, biometric_match, project_id, task_id, cost_center_id, is_billable, verdict, flags, source
  ) values (
    v_punch.organization_id, v_punch.employee_id, v_session, v_punch.client_punch_id, v_punch.punch_type,
    v_punch.break_kind, v_punch.break_code, v_punch.recorded_at_utc, v_punch.true_time_estimate_utc,
    v_punch.timezone_offset_minutes, v_punch.iana_timezone, v_punch.latitude, v_punch.longitude,
    v_punch.accuracy_meters, v_punch.wifi_bssid, v_punch.ip_address, v_punch.is_offline_sync,
    v_punch.monotonic_uptime_ms, v_punch.device_boot_id, v_punch.device_id, v_punch.device_signature_hash,
    v_punch.payload_sha256, v_punch.signature_matches, v_punch.is_mock_location, v_punch.is_jailbroken,
    v_punch.biometric_ref, v_punch.liveness_score, v_punch.biometric_match, v_punch.project_id, v_punch.task_id,
    v_punch.cost_center_id, v_punch.is_billable, v_punch.verdict, v_punch.flags, v_punch.source
  );

  return v_session;
end;
$$;

revoke all on function public.tt_record_clock_in(jsonb, date, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.tt_record_clock_in(jsonb, date, uuid, uuid, boolean) to service_role;
