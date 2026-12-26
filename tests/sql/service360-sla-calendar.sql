begin;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
begin
  perform public.service360_set_resolution_sla(org,'normal',60);
  if public.service360_save_sla_calendar(org,'Not/A_Zone',31,540,1020)<>'invalid'
    or public.service360_save_sla_calendar(org,'UTC',31,540,560)<>'invalid'
    or public.service360_save_sla_calendar(org,'America/New_York',31,540,1020)<>'saved'
    or public.service360_save_sla_calendar(org,'America/New_York',31,540,1020)<>'saved'
  then raise exception 'Calendar validation or idempotency failed'; end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_calendars')<>1
    then raise exception 'Calendar must audit only the actual change'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.service360_sla_calendars where organization_id=org)
    then raise exception 'Foreign admin can see calendar'; end if;
  begin
    perform public.service360_save_sla_calendar(org,'UTC',0,0,0);
    raise exception 'Foreign admin can remove calendar';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  existing uuid;
  due timestamptz;
begin
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'Friday calendar fixture','Fixture','2026-03-06 21:30+00') returning id,resolution_due_at into existing,due;
  if due is distinct from '2026-03-09 13:30+00'::timestamptz
    then raise exception 'SLA must carry business minutes across weekend and daylight saving: %',due; end if;
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'After hours fixture','Fixture','2026-03-09 21:00+00') returning resolution_due_at into due;
  if due is distinct from '2026-03-10 14:00+00'::timestamptz
    then raise exception 'SLA must begin at the next opening: %',due; end if;
  perform public.service360_save_sla_calendar(org,'UTC',0,0,0);
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'Elapsed fixture','Fixture','2026-03-06 21:30+00') returning resolution_due_at into due;
  if due is distinct from '2026-03-06 22:30+00'::timestamptz or not exists(
    select 1 from public.service360_tickets where id=existing and resolution_due_at='2026-03-09 13:30+00'
  ) then raise exception 'Removing calendar must restore elapsed SLA without altering existing deadlines'; end if;
end
$$;

rollback;
