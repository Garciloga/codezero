begin;
select set_config('test.workforce_org','30000000-0000-4000-8000-000000000001',true);
select set_config('test.workforce_foreign','30000000-0000-4000-8000-000000000002',true);
select set_config('test.workforce_actor','20000000-0000-4000-8000-000000000001',true);
select set_config('test.workforce_agent','20000000-0000-4000-8000-000000000003',true);
select set_config('test.workforce_employee','91000000-0000-4000-8000-000000000001',true);
select set_config('test.workforce_shift','92000000-0000-4000-8000-000000000001',true);
select set_config('test.workforce_session','93000000-0000-4000-8000-000000000001',true);
select set_config('test.workforce_clock',(now()-interval '30 minutes')::text,true);

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.workforce_actor'),true);
select public.service360_set_staff(current_setting('test.workforce_org')::uuid,current_setting('test.workforce_agent')::uuid,'agent');
select public.service360_set_routing_agent(current_setting('test.workforce_org')::uuid,current_setting('test.workforce_agent')::uuid,20,2);
select public.service360_set_routing(current_setting('test.workforce_org')::uuid,true);
do $$
declare org uuid := current_setting('test.workforce_org')::uuid;
begin
  if public.service360_routing_snapshot(org)->>'availabilitySource' <> 'manual'
    or public.service360_set_availability_source(org,'shift') <> 'invalid' then
    raise exception 'Manual routing was not preserved without Time Tracking';
  end if;
end
$$;

reset role;
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
  values (current_setting('test.workforce_org')::uuid,'time_tracking',0,now()+interval '1 day',array['fixture']);
-- The same actor has an employee record elsewhere; its active shift must not count.
insert into public.tt_employees(id,organization_id,user_id) values
  (current_setting('test.workforce_employee')::uuid,current_setting('test.workforce_org')::uuid,current_setting('test.workforce_agent')::uuid),
  ('91000000-0000-4000-8000-000000000002',current_setting('test.workforce_foreign')::uuid,current_setting('test.workforce_agent')::uuid);
insert into public.tt_shifts_scheduled values ('92000000-0000-4000-8000-000000000002',current_setting('test.workforce_foreign')::uuid,
  '91000000-0000-4000-8000-000000000002',now()-interval '2 hours',now()+interval '1 hour','SCHEDULED');

set local role authenticated;
select public.service360_set_availability_source(current_setting('test.workforce_org')::uuid,'shift');
select public.service360_set_staff(current_setting('test.workforce_org')::uuid,current_setting('test.workforce_agent')::uuid,'supervisor');
select set_config('request.jwt.claim.sub',current_setting('test.workforce_agent'),true);
do $$
begin
  begin
    perform public.service360_set_availability_source(current_setting('test.workforce_org')::uuid,'manual');
    raise exception 'Supervisor changed a data integration setting';
  exception when insufficient_privilege then null;
  end;
end
$$;
select set_config('request.jwt.claim.sub',current_setting('test.workforce_actor'),true);
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Foreign shift blocked','fixture');
reset role;
insert into public.tt_shifts_scheduled values (current_setting('test.workforce_shift')::uuid,current_setting('test.workforce_org')::uuid,
  current_setting('test.workforce_employee')::uuid,now()-interval '2 hours',now()+interval '1 hour','COVERED');

set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Scheduled assigned','fixture');
select public.service360_set_availability_source(current_setting('test.workforce_org')::uuid,'attendance');
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Missing attendance blocked','fixture');

reset role;
insert into public.tt_work_sessions (id,organization_id,employee_id,scheduled_shift_id,state,clock_in_utc)
values (current_setting('test.workforce_session')::uuid,current_setting('test.workforce_org')::uuid,
  current_setting('test.workforce_employee')::uuid,current_setting('test.workforce_shift')::uuid,'WORKING',
  current_setting('test.workforce_clock')::timestamptz);
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Active attendance assigned','fixture');

reset role;
update public.tt_work_sessions set state='ON_BREAK' where id=current_setting('test.workforce_session')::uuid;
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Active break blocked','fixture');
reset role;
update public.tt_work_sessions set state='WORKING',requires_review=true where id=current_setting('test.workforce_session')::uuid;
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Attendance under review blocked','fixture');
select public.service360_set_availability_source(current_setting('test.workforce_org')::uuid,'presence');

reset role;
update public.tt_work_sessions set requires_review=false where id=current_setting('test.workforce_session')::uuid;
insert into public.tt_time_punches_raw values (current_setting('test.workforce_org')::uuid,current_setting('test.workforce_employee')::uuid,
  current_setting('test.workforce_session')::uuid,'punch1234','CLOCK_IN','ACCEPTED','DEVICE',current_setting('test.workforce_clock')::timestamptz);
insert into public.tt_presence_shield_evidence values (current_setting('test.workforce_org')::uuid,
  current_setting('test.workforce_employee')::uuid,'punch1234',current_setting('test.workforce_clock')::timestamptz,'PROVISIONAL',100);
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Provisional presence blocked','fixture');
reset role;
update public.tt_presence_shield_evidence set result='VERIFIED',recorded_at_utc=recorded_at_utc-interval '1 minute'
  where client_punch_id='punch1234';
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Unrelated verification blocked','fixture');
reset role;
update public.tt_presence_shield_evidence set recorded_at_utc=current_setting('test.workforce_clock')::timestamptz
  where client_punch_id='punch1234';

set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Verified presence assigned','fixture');
do $$
declare snapshot jsonb := public.service360_routing_snapshot(current_setting('test.workforce_org')::uuid);
begin
  if snapshot->>'availabilitySource'<>'presence' or snapshot->'agents'->0->>'available'<>'true'
    or snapshot->'agents'->0->>'availableUntil' is not null
    or snapshot::text ~ '(punch1234|recorded_at_utc|distance|employee_id)' then
    raise exception 'Routing snapshot did not minimize attendance data';
  end if;
  begin
    perform 1 from public.tt_presence_shield_evidence;
    raise exception 'Service 360 role gained access to raw evidence';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
  values (current_setting('test.workforce_org')::uuid,'time_off',0,now()+interval '1 day',array['fixture']);
insert into public.leave_requests (
  id,tenant_id,employee_id,start_date,end_date,status,start_day_portion,end_day_portion
) values ('94000000-0000-4000-8000-000000000001',current_setting('test.workforce_org')::uuid,
  current_setting('test.workforce_employee')::uuid,(now() at time zone 'UTC')::date,(now() at time zone 'UTC')::date,
  'APPROVED','HALF_DAY_PM','HALF_DAY_PM');
insert into public.leave_request_intervals values (current_setting('test.workforce_org')::uuid,
  current_setting('test.workforce_employee')::uuid,'94000000-0000-4000-8000-000000000001',
  now()-interval '1 minute',now()+interval '1 hour');
set local role authenticated;
select public.service360_set_time_off_availability(current_setting('test.workforce_org')::uuid,true);
do $$
declare org uuid := current_setting('test.workforce_org')::uuid;
        source text;
begin
  foreach source in array array['shift','attendance','presence'] loop
    if public.service360_set_availability_source(org,source) is distinct from 'saved'
      or (public.service360_routing_snapshot(org)->'agents'->0->>'available')::boolean is distinct from false then
      raise exception 'Approved partial leave did not override % availability',source;
    end if;
  end loop;
end $$;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Partial leave overrides verified presence blocked','fixture');
select public.service360_set_time_off_availability(current_setting('test.workforce_org')::uuid,false);

reset role;
update public.tt_work_sessions set state='COMPLETED',clock_out_utc=now() where id=current_setting('test.workforce_session')::uuid;
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Clock out blocked','fixture');
reset role;
update public.tt_work_sessions set state='WORKING',clock_out_utc=null where id=current_setting('test.workforce_session')::uuid;
update public.tt_shifts_scheduled set end_utc=now()-interval '1 minute'
  where id=current_setting('test.workforce_shift')::uuid;
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Ended shift blocked','fixture');
reset role;
update public.tt_shifts_scheduled set end_utc=now()+interval '1 hour'
  where id=current_setting('test.workforce_shift')::uuid;
update public.organization_module_entitlements set active=false
  where organization_id=current_setting('test.workforce_org')::uuid and entitlement_key='time_tracking';
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Expired license blocked','fixture');
select public.service360_set_availability_source(current_setting('test.workforce_org')::uuid,'manual');
insert into public.service360_tickets (organization_id,subject,description)
values (current_setting('test.workforce_org')::uuid,'Restored manual assigned','fixture');

reset role;
do $$
begin
  if (select count(*) from public.service360_tickets where subject in
    ('Scheduled assigned','Active attendance assigned','Verified presence assigned','Restored manual assigned')
    and assigned_to=current_setting('test.workforce_agent')::uuid)<>4
    or exists(select 1 from public.service360_tickets where subject like '% blocked' and assigned_to is not null) then
    raise exception 'Workforce availability produced unexpected assignments';
  end if;
end
$$;
rollback;
