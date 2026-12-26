begin;
select set_config('test.leave_org','30000000-0000-4000-8000-000000000001',true);
select set_config('test.leave_other','30000000-0000-4000-8000-000000000002',true);
select set_config('test.leave_admin','20000000-0000-4000-8000-000000000001',true);
select set_config('test.leave_agent','20000000-0000-4000-8000-000000000003',true);
select set_config('test.leave_employee','91000000-0000-4000-8000-000000000011',true);

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.leave_admin'),true);
select public.service360_set_staff(current_setting('test.leave_org')::uuid,current_setting('test.leave_agent')::uuid,'supervisor');
select public.service360_set_routing_agent(current_setting('test.leave_org')::uuid,current_setting('test.leave_agent')::uuid,20,2);
select public.service360_set_routing(current_setting('test.leave_org')::uuid,true);
do $$
declare org uuid := current_setting('test.leave_org')::uuid;
begin
  if (public.service360_routing_snapshot(org)->>'respectTimeOff')::boolean is distinct from false
    or public.service360_set_time_off_availability(org,true) is distinct from 'invalid' then
    raise exception 'Time Off must be opt-in and licensed';
  end if;
end $$;

reset role;
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
  values (current_setting('test.leave_org')::uuid,'time_off',0,now()+interval '1 day',array['fixture']);
insert into public.tt_employees(id,organization_id,user_id,timezone) values
  (current_setting('test.leave_employee')::uuid,current_setting('test.leave_org')::uuid,current_setting('test.leave_agent')::uuid,'America/Mexico_City'),
  ('91000000-0000-4000-8000-000000000012',current_setting('test.leave_other')::uuid,current_setting('test.leave_agent')::uuid,'America/Mexico_City');
insert into public.leave_requests (id,tenant_id,employee_id,start_date,end_date,status,excluded_dates_breakdown,employee_reason) values
  ('94000000-0000-4000-8000-000000000011',current_setting('test.leave_org')::uuid,current_setting('test.leave_employee')::uuid,
    '2026-10-24','2026-10-26','APPROVED','[{"date":"2026-10-25"}]','private HR detail'),
  ('94000000-0000-4000-8000-000000000012',current_setting('test.leave_org')::uuid,current_setting('test.leave_employee')::uuid,
    '2026-10-27','2026-10-27','PENDING_APPROVAL','[]',null),
  ('94000000-0000-4000-8000-000000000013',current_setting('test.leave_org')::uuid,current_setting('test.leave_employee')::uuid,
    '2026-10-28','2026-10-28','REJECTED','[]',null),
  ('94000000-0000-4000-8000-000000000014',current_setting('test.leave_other')::uuid,'91000000-0000-4000-8000-000000000012',
    (now() at time zone 'America/Mexico_City')::date,(now() at time zone 'America/Mexico_City')::date,'APPROVED','[]',null);
insert into public.leave_requests (id,tenant_id,employee_id,start_date,end_date,status,start_day_portion,end_day_portion)
values ('94000000-0000-4000-8000-000000000015',current_setting('test.leave_org')::uuid,current_setting('test.leave_employee')::uuid,
  '2026-10-29','2026-10-29','APPROVED','HALF_DAY_PM','HALF_DAY_PM');
insert into public.leave_request_intervals values (current_setting('test.leave_org')::uuid,current_setting('test.leave_employee')::uuid,
  '94000000-0000-4000-8000-000000000015','2026-10-30 04:00Z','2026-10-30 08:00Z');

do $$
declare org uuid := current_setting('test.leave_org')::uuid;
        agent uuid := current_setting('test.leave_agent')::uuid;
        entry record;
begin
  for entry in select * from (values
    ('2026-10-25 05:59:59Z'::timestamptz,true), ('2026-10-25 06:00Z',false),
    ('2026-10-26 06:00Z',true), ('2026-10-27 06:00Z',false), ('2026-10-28 06:00Z',false),
    ('2026-10-30 03:59:59Z',false), ('2026-10-30 04:00Z',true),
    ('2026-10-30 07:59:59Z',true), ('2026-10-30 08:00Z',false)
  ) cases(at,expected)
  loop
    if codezero_private.service360_on_approved_leave(org,agent,entry.at) is distinct from entry.expected then
      raise exception 'Unexpected leave at %',entry.at;
    end if;
  end loop;
end $$;

set local role authenticated;
do $$
declare org uuid := current_setting('test.leave_org')::uuid;
        other uuid := current_setting('test.leave_other')::uuid;
        agent uuid := current_setting('test.leave_agent')::uuid;
        snapshot jsonb;
begin
  begin
    perform public.service360_set_time_off_availability(other,true);
    raise exception 'Foreign organization settings changed';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',agent::text,true);
  begin
    perform public.service360_set_time_off_availability(org,true);
    raise exception 'Supervisor changed organization leave settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform codezero_private.service360_on_approved_leave(org,agent,now());
    raise exception 'Direct employee leave lookups are exposed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.leave_requests;
    raise exception 'Direct leave records are exposed';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('test.leave_admin'),true);
  if public.service360_set_time_off_availability(org,true) is distinct from 'saved'
    or public.service360_set_time_off_availability(org,true) is distinct from 'saved' then
    raise exception 'Licensed admin could not save opt-in';
  end if;
  snapshot:=public.service360_routing_snapshot(org);
  if (snapshot->>'respectTimeOff')::boolean is distinct from true
    or (snapshot->>'enabled')::boolean is distinct from true
    or snapshot->>'availabilitySource' is distinct from 'manual'
    or (snapshot->'agents'->0->>'available')::boolean is distinct from true then
    raise exception 'Policy change reset settings or read a foreign absence: %',snapshot;
  end if;
end $$;

reset role;
update public.leave_requests set start_date=(now() at time zone 'America/Mexico_City')::date,
  end_date=(now() at time zone 'America/Mexico_City')::date,excluded_dates_breakdown='[]'
  where id='94000000-0000-4000-8000-000000000011';
set local role authenticated;
do $$
declare org uuid := current_setting('test.leave_org')::uuid;
        snapshot jsonb := public.service360_routing_snapshot(org);
begin
  if (snapshot->'agents'->0->>'available')::boolean is distinct from false
    or snapshot::text ~ '(private HR detail|employee_reason|leave_request|94000000)' then
    raise exception 'Snapshot did not return only coarse availability: %',snapshot;
  end if;
end $$;
insert into public.service360_tickets (organization_id,subject,description)
  values (current_setting('test.leave_org')::uuid,'Approved absence blocked','fixture');

reset role;
update public.leave_requests set status='CANCELLED' where id='94000000-0000-4000-8000-000000000011';
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
  values (current_setting('test.leave_org')::uuid,'Cancelled absence assigned','fixture');

reset role;
update public.leave_requests set status='APPROVED' where id='94000000-0000-4000-8000-000000000011';
update public.organization_module_entitlements set active=false where organization_id=current_setting('test.leave_org')::uuid and entitlement_key='time_off';
set local role authenticated;
insert into public.service360_tickets (organization_id,subject,description)
  values (current_setting('test.leave_org')::uuid,'Expired Time Off assigned','fixture');
select public.service360_set_time_off_availability(current_setting('test.leave_org')::uuid,false);
reset role;
do $$
begin
  if exists(select 1 from public.service360_tickets where subject='Approved absence blocked' and assigned_to is not null)
    or (select count(*) from public.service360_tickets where subject in ('Cancelled absence assigned','Expired Time Off assigned')
      and assigned_to=current_setting('test.leave_agent')::uuid)<>2 then
    raise exception 'Time Off policy produced unexpected assignments';
  end if;
  if (select count(*) from public.service360_audit where organization_id=current_setting('test.leave_org')::uuid
    and entity='service360_routing_settings' and changes ? 'respect_time_off')<>2 then
    raise exception 'Time Off policy changes were not audited exactly once';
  end if;
end $$;
rollback;
