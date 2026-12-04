begin;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.sla_closure', (date_trunc('week',now() at time zone 'UTC')::date+7)::text,true);

set local role authenticated;
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  monday date:=current_setting('test.sla_closure')::date;
begin
  perform public.service360_set_resolution_sla(org,'normal',60);
  if public.service360_set_sla_closure(org,monday,true)<>'invalid'
    or public.service360_save_sla_calendar(org,'UTC',31,540,1020)<>'saved'
    or public.service360_set_sla_closure(org,monday+731,true)<>'invalid'
    or public.service360_set_sla_closure(org,monday,true)<>'saved'
    or public.service360_set_sla_closure(org,monday,true)<>'saved'
  then raise exception 'Closure validation or idempotency failed'; end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_closures')<>1
    then raise exception 'Closure retry added audit entries'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.service360_sla_closures where organization_id=org)
    then raise exception 'Foreign admin can see closure'; end if;
  begin
    perform public.service360_set_sla_closure(org,monday,false);
    raise exception 'Foreign admin can remove closure';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  monday date:=current_setting('test.sla_closure')::date;
  friday_start timestamptz:=((monday-3)+time '16:30') at time zone 'UTC';
  regular_due timestamptz:=(monday+time '09:30') at time zone 'UTC';
  holiday_due timestamptz:=((monday+1)+time '09:30') at time zone 'UTC';
  ticket uuid;
  due timestamptz;
begin
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA closure fixture','Fixture',friday_start) returning id,resolution_due_at into ticket,due;
  if due is distinct from holiday_due then raise exception 'SLA counted a holiday: %',due; end if;
  perform public.service360_save_sla_calendar(org,'UTC',0,0,0);
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA elapsed fixture','Fixture',friday_start) returning resolution_due_at into due;
  if due is distinct from friday_start+interval '1 hour' then raise exception 'Elapsed SLA respected a closure: %',due; end if;
  perform public.service360_save_sla_calendar(org,'UTC',31,540,1020);
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA reenabled fixture','Fixture',friday_start) returning resolution_due_at into due;
  if due is distinct from holiday_due then raise exception 'Closure was lost on reenable: %',due; end if;
  perform public.service360_set_sla_closure(org,monday,false);
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA closure removed fixture','Fixture',friday_start) returning resolution_due_at into due;
  if due is distinct from regular_due or not exists(
    select 1 from public.service360_tickets where id=ticket and resolution_due_at=holiday_due
  ) then raise exception 'Removing closure changed existing deadlines or failed to restore the regular schedule'; end if;
end
$$;
rollback;
