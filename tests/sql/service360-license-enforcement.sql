begin;
insert into public.service360_plan_limits(organization_id,monthly_conversations,monthly_voice_minutes)
  values ('30000000-0000-4000-8000-000000000001',
    (select count(*) from public.service360_tickets where organization_id='30000000-0000-4000-8000-000000000001'
      and created_at >= date_trunc('month', statement_timestamp() at time zone 'UTC') at time zone 'UTC')::int + 1,
    0);

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  org uuid := '30000000-0000-4000-8000-000000000001';
  first_ticket uuid;
begin
  insert into public.service360_tickets(organization_id,subject,description) values (org,'Dentro del límite','Texto')
    returning id into first_ticket;
  begin
    insert into public.service360_tickets(organization_id,subject,description) values (org,'Fuera del límite','Texto');
    raise exception 'ticket above monthly limit was created';
  exception when raise_exception then
    if sqlerrm <> 'SERVICE360_LIMIT_CONVERSATIONS' then raise; end if;
  end;
  begin
    perform public.service360_record_call(org,first_ticket,gen_random_uuid(),'inbound','answered',30);
    raise exception 'call above voice limit was recorded';
  exception when raise_exception then
    if sqlerrm <> 'SERVICE360_LIMIT_VOICE' then raise; end if;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  insert into public.service360_tickets(organization_id,subject,description)
    values ('30000000-0000-4000-8000-000000000002','Otra organización sin límites','Texto');
end
$$;
rollback;
