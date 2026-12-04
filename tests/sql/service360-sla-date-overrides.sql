begin;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
set local role authenticated;

do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  saturday date:=(date_trunc('week',now() at time zone 'UTC')::date+12);

begin
  perform public.service360_set_resolution_sla(org,'normal',60);
  perform public.service360_save_sla_calendar(org,'UTC',31,540,1020);
  if public.service360_set_sla_hours(org,saturday,660,680)<>'invalid'
    or public.service360_set_sla_hours(org,saturday,660,780)<>'saved'
    or public.service360_set_sla_hours(org,saturday,660,780)<>'saved'
  then raise exception 'Special hours validation or idempotency failed'; end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_sla_closures')<>1
    then raise exception 'Special hours retry added audit entries'; end if;
  perform set_config('test.sla_special_date',saturday::text,true);
end
$$;

reset role;
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  saturday date:=current_setting('test.sla_special_date')::date;
  ticket uuid;
  due timestamptz;
  opened_at timestamptz:=(saturday+time '10:30') at time zone 'UTC';
  special_due timestamptz:=(saturday+time '12:00') at time zone 'UTC';
  regular_due timestamptz:=((saturday+2)+time '10:00') at time zone 'UTC';
begin
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA weekend opening','Fixture',opened_at) returning id,resolution_due_at into ticket,due;
  if due is distinct from special_due then raise exception 'Special Saturday opening ignored: %',due; end if;
  perform public.service360_set_sla_closure(org,saturday,true);
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA override replaced with closure','Fixture',opened_at) returning resolution_due_at into due;
  if due is distinct from regular_due then raise exception 'Full closure did not replace opening: %',due; end if;
  perform public.service360_set_sla_closure(org,saturday,false);
  insert into public.service360_tickets(organization_id,subject,description,created_at)
    values(org,'SLA exception removed','Fixture',opened_at) returning resolution_due_at into due;
  if due is distinct from regular_due or not exists(
    select 1 from public.service360_tickets where id=ticket and resolution_due_at=special_due
  ) then raise exception 'Removing the override did not restore the default schedule or changed the saved deadline'; end if;
end
$$;
rollback;
