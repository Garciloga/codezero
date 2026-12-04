begin;
insert into public.profiles (id,status,role) values ('20000000-0000-4000-8000-000000000004','active','learner');
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Agent with room','learner');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_set_staff('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','agent');
select public.service360_set_staff('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','agent');

insert into public.service360_tickets(organization_id,subject,description,priority) values
 ('30000000-0000-4000-8000-000000000001','Queue low','fixture','low'),
 ('30000000-0000-4000-8000-000000000001','Queue urgent','fixture','urgent');

do $$
declare
  org constant uuid := '30000000-0000-4000-8000-000000000001';
  agent constant uuid := '20000000-0000-4000-8000-000000000003';
  second constant uuid := '20000000-0000-4000-8000-000000000004';
begin
  if public.service360_routing_snapshot(org)->>'enabled' <> 'false' or public.service360_route_backlog(org)<>0
    then raise exception 'Routing is not opt-in'; end if;
  if public.service360_set_routing_agent(org,agent,1,2)<>'saved'
    or public.service360_set_routing_agent(org,second,1,2)<>'saved'
    or public.service360_set_routing_agent(org,second,1,null)<>'saved'
    or public.service360_set_routing_agent(org,agent,0,2)<>'invalid'
    or public.service360_set_routing_agent(org,'20000000-0000-4000-8000-000000000002',1,2)<>'invalid' then
    raise exception 'Invalid roster configuration was accepted';
  end if;
  perform public.service360_set_routing(org,true);
end
$$;

insert into public.service360_tickets(organization_id,subject,description) values
 ('30000000-0000-4000-8000-000000000001','New first','fixture');

set local role service_role;
select public.service360_receive_external('32000000-0000-4000-8000-000000000001',repeat('e',64),
  'routing-event','routing-thread','New inbound','fixture');

set local role authenticated;
insert into public.service360_tickets(organization_id,subject,description) values
 ('30000000-0000-4000-8000-000000000001','New overflow','fixture');

do $$
declare
  org constant uuid := '30000000-0000-4000-8000-000000000001';
  agent constant uuid := '20000000-0000-4000-8000-000000000003';
  second constant uuid := '20000000-0000-4000-8000-000000000004';
begin
  if not exists(select 1 from public.service360_tickets where subject='New first' and assigned_to=agent)
    or not exists(select 1 from public.service360_tickets where subject='New inbound' and assigned_to=second)
    or not exists(select 1 from public.service360_tickets where subject='New overflow' and assigned_to is null)
    or public.service360_route_backlog(org)<>0 then
    raise exception 'Availability, capacity or provider ingress was ignored';
  end if;

  update public.service360_tickets set status='closed' where organization_id=org and subject='New first';
  if public.service360_route_backlog(org)<>1 then raise exception 'Did not distribute the freed slot'; end if;
  if not exists(select 1 from public.service360_tickets where subject='Queue urgent' and assigned_to=agent)
    or not exists(select 1 from public.service360_tickets where subject='Queue low' and assigned_to is null)
    then raise exception 'Queue did not honor priority'; end if;

  -- Manual assignments remain available to supervisors, even when the engine is at capacity.
  update public.service360_tickets set assigned_to=agent where organization_id=org and subject='Queue low';
  if not exists(select 1 from public.service360_tickets where subject='Queue low' and assigned_to=agent) then
    raise exception 'Existing manual reassignment changed';
  end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
begin
  begin
    perform public.service360_route_backlog('30000000-0000-4000-8000-000000000001');
    raise exception 'Agent controlled the queue';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.service360_routing_agents;
    raise exception 'Agent read raw routing configuration';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  begin
    perform public.service360_routing_snapshot('30000000-0000-4000-8000-000000000001');
    raise exception 'Supervisor saw a foreign routing roster';
  exception when insufficient_privilege then null;
  end;
end
$$;
insert into public.service360_tickets(organization_id,subject,description)
  values ('30000000-0000-4000-8000-000000000002','Foreign ticket','fixture');

reset role;
update public.service360_routing_agents set available_until=now()-interval '1 minute'
  where organization_id='30000000-0000-4000-8000-000000000001' and user_id='20000000-0000-4000-8000-000000000004';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
update public.service360_tickets set status='resolved' where organization_id='30000000-0000-4000-8000-000000000001' and subject='New inbound';
insert into public.service360_tickets(organization_id,subject,description)
  values ('30000000-0000-4000-8000-000000000001','After expiration','fixture');

reset role;
do $$
begin
  if exists(select 1 from public.service360_tickets where subject in ('Foreign ticket','After expiration') and assigned_to is not null) then
    raise exception 'Routing used another tenant or an expired availability window';
  end if;
  if (select count(*) from public.service360_audit where entity='service360_routing' and changes->>'source'='new_ticket')<>2
    or (select count(*) from public.service360_audit where entity='service360_routing' and changes->>'source'='backlog')<>1 then
    raise exception 'Routing changes are missing from audit or mislabeled';
  end if;
end
$$;
insert into public.service360_tickets(organization_id,subject,description,created_at,created_by)
select '30000000-0000-4000-8000-000000000001','Demand fixture','fixture',
  (((statement_timestamp() at time zone 'UTC')::date-7)::timestamp at time zone 'UTC'),
  '20000000-0000-4000-8000-000000000001'
from generate_series(1,4);
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  org constant uuid := '30000000-0000-4000-8000-000000000001';
  today date := (statement_timestamp() at time zone 'UTC')::date;
begin
  if (select count(*) from public.service360_workforce_demand(org)) <> 35
    or (select observed from public.service360_workforce_demand(org) where work_day=today-7) is distinct from 4
    or (select forecast from public.service360_workforce_demand(org) where work_day=today) is distinct from 1
    or (select observed from public.service360_workforce_demand(org) where work_day=today-1) is distinct from 0
    then raise exception 'Demand window or weekday average is incorrect'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.service360_workforce_demand(org)) then raise exception 'Foreign demand was visible'; end if;
end
$$;
rollback;
