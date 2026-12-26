-- Run against a disposable PostgreSQL database after loading the Service 360° migration.
begin;
do $$
begin
  if not exists(select 1 from public.commercial_modules where key='service_360' and seat_based
    and flow='legacy:organization-contract' and entitlement_keys=array['service_360'])
    then raise exception 'Service 360 commercial registration is missing or sellable online'; end if;
end
$$;
insert into public.organizations (id,name) values
 ('10000000-0000-4000-8000-000000000001','Fixture A'),
 ('10000000-0000-4000-8000-000000000002','Fixture B'),
 ('10000000-0000-4000-8000-000000000003','Fixture internal');

insert into public.profiles(id,status,role) values
 ('20000000-0000-4000-8000-000000000001','active','learner'),
 ('20000000-0000-4000-8000-000000000002','active','learner'),
 ('20000000-0000-4000-8000-000000000003','active','learner'),
 ('20000000-0000-4000-8000-000000000004','active','learner'),
 ('20000000-0000-4000-8000-000000000005','active','learner'),
 ('20000000-0000-4000-8000-000000000006','active','learner');

insert into public.organization_memberships(organization_id,user_id,display_name,role) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','A admin','admin'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','A agent','learner'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','A viewer','learner'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','A supervisor','learner'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','B admin','admin'),
 ('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000006','Internal admin','admin');

insert into public.platform_internal_organizations(organization_id,internal_key)
 values ('10000000-0000-4000-8000-000000000003','garciloga_platform');

insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
 select id,'service_360',0,now()+interval '1 day',array['service360_fixture'] from public.organizations;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);

do $$
declare
  a constant uuid := '10000000-0000-4000-8000-000000000001';
  b constant uuid := '10000000-0000-4000-8000-000000000002';
  ticket uuid;
  brand uuid;
  foreign_brand uuid;
  unit_a uuid;
  department_a uuid;
  agent constant uuid := '20000000-0000-4000-8000-000000000003';
  admin_b constant uuid := '20000000-0000-4000-8000-000000000002';
begin
  if public.service360_access(a)->>'configure' <> 'true' or public.service360_access(b)->>'read' <> 'false' then
    raise exception 'invalid access matrix for A admin';
  end if;
  perform public.service360_set_staff(a,'20000000-0000-4000-8000-000000000003','agent');
  perform public.service360_set_staff(a,'20000000-0000-4000-8000-000000000004','viewer');
  perform public.service360_set_staff(a,'20000000-0000-4000-8000-000000000005','agent');
  perform public.service360_set_staff(a,'20000000-0000-4000-8000-000000000005','supervisor');
  insert into public.service360_brands(organization_id,name) values(a,'Fixture brand A') returning id into brand;
  insert into public.service360_business_units(organization_id,name) values(a,'Unit A') returning id into unit_a;
  insert into public.service360_departments(organization_id,business_unit_id,name)
    values(a,unit_a,'Department A') returning id into department_a;
  perform public.service360_set_resolution_sla(a,'normal',20);
  insert into public.service360_tickets(organization_id,brand_id,department_id,subject,description)
    values(a,brand,department_a,'Fixture restricted A','Fixture body A') returning id into ticket;
  insert into public.service360_notes(organization_id,ticket_id,body) values(a,ticket,'Fixture internal note A');
  perform public.service360_set_resolution_sla(a,'normal',60);
  if not exists(select 1 from public.service360_tickets where organization_id=a and id=ticket
    and resolution_due_at=created_at+interval '20 minutes') then
    raise exception 'ticket did not freeze the SLA deadline at intake';
  end if;
  update public.service360_tickets set status='closed',priority='urgent' where organization_id=a and id=ticket and revision=1;
  if not exists(select 1 from public.service360_tickets where organization_id=a and id=ticket and revision=2 and resolved_at is not null) then
    raise exception 'ticket revision did not advance';
  end if;
  update public.service360_tickets set status='pending' where organization_id=a and id=ticket and revision=1;
  if found then raise exception 'stale update modified ticket'; end if;
  update public.service360_tickets set status='open' where organization_id=a and id=ticket and revision=2;
  if public.service360_queue_summary(a) is distinct from '{"backlog":1,"unassigned":1,"urgent":1,"mine":0,"sla_alerts":1}'::jsonb
    or public.service360_queue_summary(b) is not null then
    raise exception 'invalid operating counts or tenant summary isolation';
  end if;
  if (select count(*) from public.service360_audit where organization_id=a and ticket_id=ticket) <> 4 then
    raise exception 'missing transactional audit events';
  end if;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  insert into public.service360_brands(organization_id,name) values(b,'Fixture brand B') returning id into foreign_brand;
  if exists(select 1 from public.service360_tickets where id=ticket)
    or exists(select 1 from public.service360_notes where ticket_id=ticket)
    or exists(select 1 from public.service360_audit where ticket_id=ticket)
    or exists(select 1 from public.service360_staff where organization_id=a)
    or exists(select 1 from public.service360_brands where id=brand)
    or exists(select 1 from public.service360_business_units where id=unit_a)
    or exists(select 1 from public.service360_departments where id=department_a)
    or exists(select 1 from public.service360_sla_rules where organization_id=a) then
    raise exception 'B admin read records in A';
  end if;
  begin
    insert into public.service360_departments(organization_id,business_unit_id,name) values(b,unit_a,'Forbidden');
    raise exception 'cross-tenant business unit foreign key is missing';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.service360_tickets(organization_id,department_id,subject,description)
      values(b,department_a,'Forbidden','Forbidden');
    raise exception 'cross-tenant department foreign key is missing';
  exception when foreign_key_violation then null;
  end;
  update public.service360_tickets set status='pending' where id=ticket;
  if found then raise exception 'B admin updated an A ticket'; end if;
  begin
    insert into public.service360_notes(organization_id,ticket_id,body) values(a,ticket,'Forbidden');
    raise exception 'B admin wrote a note in A';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.service360_notes(organization_id,ticket_id,body) values(b,ticket,'Forbidden');
    raise exception 'cross-tenant note foreign key is missing';
  exception when foreign_key_violation then null;
  end;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
  begin
    insert into public.service360_tickets(organization_id,brand_id,subject,description)
      values(a,foreign_brand,'Forbidden','Forbidden');
    raise exception 'cross-tenant brand foreign key is missing';
  exception when foreign_key_violation then null;
  end;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
  if public.service360_access(a)->>'write' <> 'true' or public.service360_access(a)->>'configure' <> 'false'
    or exists(select 1 from public.service360_audit where ticket_id=ticket) then
    raise exception 'invalid agent access matrix';
  end if;
  begin
    perform public.service360_set_resolution_sla(a,'normal',30);
    raise exception 'agent changed the SLA rule';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.service360_tickets set assigned_to=agent where organization_id=a and id=ticket;
    raise exception 'agent assigned a ticket';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_set_staff(a,'20000000-0000-4000-8000-000000000003','supervisor');
    raise exception 'agent promoted their own role';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000004',true);
  if not exists(select 1 from public.service360_tickets where id=ticket) then raise exception 'viewer cannot read'; end if;
  update public.service360_tickets set status='pending' where id=ticket;
  if found then raise exception 'viewer modified a ticket'; end if;
  begin
    insert into public.service360_notes(organization_id,ticket_id,body) values(a,ticket,'Forbidden');
    raise exception 'viewer created a note';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',true);
  if (select count(*) from public.service360_audit where ticket_id=ticket) <> 4 then
    raise exception 'supervisor cannot read audit log';
  end if;
  if (select count(*) from public.service360_assignment_options(a)) <> 2
    or exists(select 1 from public.service360_assignment_options(b)) then
    raise exception 'assignment list crossed a tenant boundary or exposed a viewer';
  end if;
  begin
    update public.service360_tickets set assigned_to=admin_b where organization_id=a and id=ticket;
    raise exception 'supervisor assigned a foreign member';
  exception when insufficient_privilege then null;
  end;
  update public.service360_tickets set assigned_to=agent where organization_id=a and id=ticket and revision=3;
  if not exists(select 1 from public.service360_audit where organization_id=a and ticket_id=ticket
    and changes->'assigned_to'->>'after'=agent::text) then
    raise exception 'missing assignment audit event';
  end if;
  perform set_config('request.jwt.claim.sub',agent::text,true);
  if public.service360_queue_summary(a) is distinct from '{"backlog":1,"unassigned":0,"urgent":1,"mine":1,"sla_alerts":1}'::jsonb then
    raise exception 'assignment did not update the queue summary';
  end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',true);
  begin
    delete from public.service360_audit where ticket_id=ticket;
    raise exception 'supervisor deleted audit history';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000006',true);
  if public.service360_access('10000000-0000-4000-8000-000000000003')->>'read' <> 'false' then
    raise exception 'internal platform organization gained access';
  end if;
  perform set_config('request.jwt.claim.sub',agent::text,true);
  for i in 1..60 loop
    insert into public.service360_notes(organization_id,ticket_id,body) values(a,ticket,'Quota fixture');
  end loop;
  begin
    insert into public.service360_notes(organization_id,ticket_id,body) values(a,ticket,'Over limit');
    raise exception 'quota accepted a sixty-first write';
  exception when raise_exception then
    if sqlerrm <> 'SERVICE360_RATE_LIMIT' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
  insert into public.service360_notes(organization_id,ticket_id,body) values(a,ticket,'Independent quota');
  delete from public.service360_sla_rules where organization_id=a and priority='normal';
  if not exists(select 1 from public.service360_tickets where id=ticket and resolution_due_at is not null)
    or exists(select 1 from public.service360_sla_rules where organization_id=a) then
    raise exception 'policy removal unexpectedly changed an existing obligation';
  end if;
end
$$;

reset role;
-- Backdate synthetic tickets inside this rolled-back fixture.
grant insert (created_at) on public.service360_tickets to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
declare
  org constant uuid := '10000000-0000-4000-8000-000000000002';
  ticket uuid;
  canonical uuid;
  brand uuid;
begin
  insert into public.service360_brands(organization_id,name) values(org,'Duplicate comparison fixture') returning id into brand;
  insert into public.service360_tickets(organization_id,brand_id,subject,description,created_at)
    values(org,brand,'Category fixture','Synthetic text',now()-interval '1 day') returning id into ticket;
  insert into public.service360_tickets(organization_id,brand_id,subject,description,created_at)
    values(org,brand,'CATEGORY FIXTURE','Synthetic text',now()-interval '2 days') returning id into canonical;
  insert into public.service360_tickets(organization_id,brand_id,subject,description,created_at)
    values(org,brand,'Category fixture','Synthetic text',now()-interval '32 days');
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'Category fixture','Synthetic text',now()-interval '2 days');
  if (select array_agg(s.ticket_id) from public.service360_duplicate_suggestions(org,ticket) s)
    is distinct from array[canonical] then raise exception 'Duplicate candidates did not respect subject, brand and lookback'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
  if exists(select 1 from public.service360_duplicate_suggestions(org,ticket))
    then raise exception 'Foreign tenant can see duplicate proposals'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if public.service360_link_duplicate(org,ticket,ticket,null)<>'invalid'
    or public.service360_link_duplicate(org,ticket,canonical,null)<>'saved'
    or public.service360_link_duplicate(org,ticket,canonical,null)<>'saved'
    or public.service360_link_duplicate(org,canonical,ticket,null)<>'invalid'
    or public.service360_link_duplicate(org,ticket,null,null)<>'conflict'
    then raise exception 'Duplicate relationship accepted invalid or stale changes'; end if;
  if exists(select 1 from public.service360_duplicate_suggestions(org,ticket))
    then raise exception 'Linked source still shows duplicate proposals'; end if;
  if (select count(*) from public.service360_audit where ticket_id=ticket and entity='service360_ticket_duplicates')<>1
    then raise exception 'Duplicate retry added audit'; end if;
  if public.service360_link_duplicate(org,ticket,null,canonical)<>'saved'
    then raise exception 'Duplicate link cannot be removed'; end if;
  update public.service360_tickets set category='incident' where organization_id=org and id=ticket and revision=1;
  if not exists(select 1 from public.service360_tickets where organization_id=org and id=ticket and category='incident' and revision=2)
    or not exists(select 1 from public.service360_audit where organization_id=org and ticket_id=ticket and changes#>>'{category,after}'='incident')
    then raise exception 'Category was not persisted and audited'; end if;
  begin
    update public.service360_tickets set category='unknown' where organization_id=org and id=ticket;
    raise exception 'Invalid ticket category accepted';
  exception when check_violation then null;
  end;
end
$$;

reset role;
delete from public.organization_memberships
where organization_id='10000000-0000-4000-8000-000000000001'
  and user_id='20000000-0000-4000-8000-000000000003';
do $$
begin
  if exists(select 1 from public.service360_tickets where assigned_to is not null) then
    raise exception 'membership removal left a dangling assignment';
  end if;
end
$$;
update public.organization_module_entitlements set valid_until=now()-interval '1 second'
where organization_id='10000000-0000-4000-8000-000000000001';
update public.organization_module_entitlements set seat_limit=1
where organization_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
  if exists(select 1 from public.service360_tickets) then raise exception 'expired license read tickets'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if public.service360_access('10000000-0000-4000-8000-000000000002')->>'read' <> 'false' then
    raise exception 'seat required but not assigned';
  end if;
end
$$;

set local role anon;
do $$
begin
  begin
    perform 1 from public.service360_tickets;
    raise exception 'anonymous role could query tickets';
  exception when insufficient_privilege then null;
  end;
end
$$;
rollback;
