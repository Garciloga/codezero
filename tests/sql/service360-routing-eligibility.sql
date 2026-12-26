begin;
insert into public.profiles (id,status,role) values
 ('20000000-0000-4000-8000-000000000004','active','learner'),
 ('20000000-0000-4000-8000-000000000005','active','learner');
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Portuguese agent','learner'),
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','Other department','learner');
insert into public.service360_business_units (organization_id,id,name) values
 ('30000000-0000-4000-8000-000000000001','37000000-0000-4000-8000-000000000001','Operations'),
 ('30000000-0000-4000-8000-000000000002','37000000-0000-4000-8000-000000000002','Foreign unit');
insert into public.service360_departments (organization_id,business_unit_id,id,name) values
 ('30000000-0000-4000-8000-000000000001','37000000-0000-4000-8000-000000000001','38000000-0000-4000-8000-000000000001','Billing'),
 ('30000000-0000-4000-8000-000000000001','37000000-0000-4000-8000-000000000001','38000000-0000-4000-8000-000000000002','Other'),
 ('30000000-0000-4000-8000-000000000002','37000000-0000-4000-8000-000000000002','38000000-0000-4000-8000-000000000003','Foreign department');

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.route_org','30000000-0000-4000-8000-000000000001',true);
select set_config('test.route_dept','38000000-0000-4000-8000-000000000001',true);
select set_config('test.route_second','38000000-0000-4000-8000-000000000002',true);
select set_config('test.route_foreign','38000000-0000-4000-8000-000000000003',true);

do $$
declare
  org uuid := current_setting('test.route_org')::uuid;
  dept uuid := current_setting('test.route_dept')::uuid;
  a2 uuid := current_setting('test.route_second')::uuid;
  foreign_dept uuid := current_setting('test.route_foreign')::uuid;
  spanish constant uuid := '20000000-0000-4000-8000-000000000003';
  portuguese constant uuid := '20000000-0000-4000-8000-000000000004';
  other_team constant uuid := '20000000-0000-4000-8000-000000000005';
  channel constant uuid := '32000000-0000-4000-8000-000000000001';
begin
  perform public.service360_set_staff(org,spanish,'agent');
  perform public.service360_set_staff(org,portuguese,'agent');
  perform public.service360_set_staff(org,other_team,'agent');
  perform public.service360_set_routing_agent(org,spanish,4,2);
  perform public.service360_set_routing_agent(org,portuguese,4,2);
  perform public.service360_set_routing_agent(org,other_team,4,2);
  if public.service360_set_agent_eligibility(org,spanish,array[dept],array['es','en'],array['billing','refund'])<>'saved'
    or public.service360_set_agent_eligibility(org,portuguese,array[dept],array['es','pt'],array['billing'])<>'saved'
    or public.service360_set_agent_eligibility(org,other_team,array[a2],array['es','pt'],array['billing','refund'])<>'saved'
    or public.service360_set_agent_eligibility(org,other_team,array[foreign_dept],array['es'],array['billing'])<>'invalid'
    or public.service360_set_agent_eligibility(org,other_team,array[a2],array['es',null],array['billing'])<>'invalid'
    or public.service360_set_department_rule(org,dept,true,'es',array['billing','refund'])<>'saved'
    or public.service360_set_department_rule(org,dept,true,'es',array['bad skill'])<>'invalid'
    or public.service360_set_channel_department(org,channel,foreign_dept)<>'invalid'
    or public.service360_set_channel_department(org,channel,dept)<>'saved' then
    raise exception 'Eligibility configuration accepted a foreign department or invalid input';
  end if;
  perform public.service360_set_routing(org,true);
end
$$;

insert into public.service360_tickets(organization_id,subject,description,department_id,routing_language,priority) values
 (current_setting('test.route_org')::uuid,'Qualified default','fixture',current_setting('test.route_dept')::uuid,null,'normal'),
 (current_setting('test.route_org')::uuid,'Qualified override','fixture',current_setting('test.route_dept')::uuid,'en','high'),
 (current_setting('test.route_org')::uuid,'Blocked by skill','fixture',current_setting('test.route_dept')::uuid,'pt','normal'),
 (current_setting('test.route_org')::uuid,'Blocked urgent','fixture',current_setting('test.route_dept')::uuid,'fr','urgent');

set local role service_role;
select set_config('request.jwt.claim.sub','',true);
select public.service360_receive_external('32000000-0000-4000-8000-000000000001',repeat('e',64),
  'eligibility-event','eligibility-thread','External configured department','fixture');

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  org uuid := current_setting('test.route_org')::uuid;
  dept uuid := current_setting('test.route_dept')::uuid;
  spanish constant uuid := '20000000-0000-4000-8000-000000000003';
  portuguese constant uuid := '20000000-0000-4000-8000-000000000004';
  pending_ticket uuid;
begin
  if (select count(*) from public.service360_tickets where assigned_to=spanish and department_id=dept
      and subject in ('Qualified default','Qualified override','External configured department'))<>3
    or exists(select 1 from public.service360_tickets where subject in ('Blocked by skill','Blocked urgent') and assigned_to is not null)
    then raise exception 'Routing did not enforce department, all required skills and selected language'; end if;
  if public.service360_set_department_rule(org,dept,true,'es',array['billing'])<>'saved'
    then raise exception 'Unable to amend department rule'; end if;
  if public.service360_route_backlog(org)<>1 then raise exception 'An incompatible ticket blocked the queue'; end if;
  if not exists(select 1 from public.service360_tickets where subject='Blocked by skill' and assigned_to=portuguese)
    then raise exception 'Queued ticket used the wrong language or qualification'; end if;
  select id into pending_ticket from public.service360_tickets where subject='Blocked urgent';
  if public.service360_set_ticket_eligibility(org,pending_ticket,1,dept,'fr')<>'saved'
    or public.service360_set_ticket_eligibility(org,pending_ticket,1,dept,'pt')<>'saved'
    or public.service360_set_ticket_eligibility(org,pending_ticket,1,dept,'en')<>'conflict' then
    raise exception 'Ticket metadata revisions were not fenced';
  end if;
  if public.service360_route_backlog(org)<>1 then raise exception 'Updated language was not applied to backlog'; end if;
  if not exists(select 1 from public.service360_tickets where id=pending_ticket and assigned_to=portuguese)
    or public.service360_set_ticket_eligibility(org,pending_ticket,3,dept,'en')<>'conflict'
    then raise exception 'Assigned tickets were incorrectly reassigned'; end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  begin
    perform public.service360_eligibility_snapshot(current_setting('test.route_org')::uuid);
    raise exception 'Other organization could read qualifications';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;
rollback;
