begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.twilio_channel',public.service360_configure_channel(
  '30000000-0000-4000-8000-000000000001',null,'31000000-0000-4000-8000-000000000001','Phone fixture',repeat('d',64))::text,true);

do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  channel uuid:=current_setting('test.twilio_channel')::uuid;
begin
  begin
    perform public.service360_receive_twilio_call(channel,repeat('d',64),repeat('c',64),'inbound','answered',12);
    raise exception 'Authenticated user invoked Twilio receipt';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  begin
    perform public.service360_enable_phone_channel(org,channel);
    raise exception 'Foreign administrator converted phone channel';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
  if public.service360_enable_phone_channel(org,channel) is distinct from 'saved' then
    raise exception 'Dedicated phone channel was not enabled';
  end if;
end $$;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare channel uuid:=current_setting('test.twilio_channel')::uuid;
begin
  if public.service360_receive_twilio_call(channel,repeat('a',64),repeat('c',64),'inbound','answered',12)->>'status' is distinct from 'unauthorized'
    or public.service360_receive_twilio_call('32000000-0000-4000-8000-000000000001',repeat('e',64),repeat('c',64),'inbound','answered',12)->>'status' is distinct from 'unauthorized'
    or public.service360_receive_twilio_call(channel,repeat('d',64),repeat('c',64),'inbound','answered',12)->>'status' is distinct from 'accepted'
    or public.service360_receive_twilio_call(channel,repeat('d',64),repeat('c',64),'inbound','answered',12)->>'status' is distinct from 'duplicate'
    or public.service360_receive_twilio_call(channel,repeat('d',64),repeat('c',64),'inbound','answered',13)->>'status' is distinct from 'conflict'
  then raise exception 'Twilio acceptance, channel scope or retry contract was violated'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  channel uuid:=current_setting('test.twilio_channel')::uuid;
  target uuid;
begin
  select id into strict target from public.service360_tickets where (organization_id,external_channel_id)=(org,channel)
    and brand_id='31000000-0000-4000-8000-000000000001';
  if (select count(*) from public.service360_calls
      where (organization_id,ticket_id)=(org,target) and source='twilio' and recorded_by is null and duration_seconds=12)<>1
  then raise exception 'Provider fixture did not record one normalized call'; end if;
  begin
    perform public.service360_enqueue_reply(org,target,gen_random_uuid(),'A text reply must be blocked');
    raise exception 'Phone channel was permitted to enqueue text';
  exception when check_violation then null;
  end;
end $$;
rollback;
