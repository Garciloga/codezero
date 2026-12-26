-- Uses the two organizations and authenticated account from the ingress fixture.
begin;
set local role service_role;
select set_config('test.outbound_ticket', public.service360_receive_external(
  '32000000-0000-4000-8000-000000000001',repeat('e',64),'outbound-event','outbound-thread','Question','Body')->>'ticketId',true);
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  a constant uuid := '30000000-0000-4000-8000-000000000001';
  delivery constant uuid := '42000000-0000-4000-8000-000000000001';
  ticket uuid := current_setting('test.outbound_ticket')::uuid;
begin
  if public.service360_enqueue_reply(a,ticket,delivery,'Reply') <> 'queued'
    or public.service360_enqueue_reply(a,ticket,delivery,'Reply') <> 'queued'
    or public.service360_enqueue_reply(a,ticket,delivery,'Changed body') <> 'conflict' then
    raise exception 'outbound enqueue idempotence failed';
  end if;
  if (select count(id) from public.service360_outbound_messages where id=delivery) <> 1 then
    raise exception 'duplicate agent requests enqueued more than one reply';
  end if;
  begin
    perform lease_token from public.service360_outbound_messages;
    raise exception 'lease token readable by tenant user';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_external_delivery('32000000-0000-4000-8000-000000000001',repeat('e',64),'claim',null,null,null);
    raise exception 'tenant role could claim provider deliveries';
  exception when insufficient_privilege then null;
  end;
end
$$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists(select id from public.service360_outbound_messages) then raise exception 'outbound history not isolated'; end if;
  if public.service360_enqueue_reply('30000000-0000-4000-8000-000000000002',current_setting('test.outbound_ticket')::uuid,
    '42000000-0000-4000-8000-000000000002','Wrong organization') <> 'unavailable' then
    raise exception 'foreign operator targeted an external ticket';
  end if;
end
$$;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare
  channel constant uuid := '32000000-0000-4000-8000-000000000001';
  delivery constant uuid := '42000000-0000-4000-8000-000000000001';
  digest constant text := repeat('e',64);
  lease jsonb;
begin
  if public.service360_external_delivery(channel,repeat('d',64),'claim',null,null,null)->>'status' <> 'unauthorized' then
    raise exception 'incorrect digest claimed an external reply';
  end if;
  lease := public.service360_external_delivery(channel,digest,'claim',null,null,null);
  if lease->>'status' <> 'leased' or lease->>'deliveryId' <> delivery::text or lease->>'body' <> 'Reply'
    or lease->>'threadId' <> 'outbound-thread' or lease->>'attempt' <> '1' then
    raise exception 'lease did not preserve the reply envelope: %',lease;
  end if;
  if public.service360_external_delivery(channel,digest,'claim',null,null,null)->>'status' <> 'empty'
    or public.service360_external_delivery(channel,digest,'ack',delivery,gen_random_uuid(),'sent')->>'status' <> 'conflict' then
    raise exception 'active delivery double-claimed or wrong lease accepted';
  end if;
  if public.service360_external_delivery(channel,digest,'ack',delivery,(lease->>'leaseToken')::uuid,'retry')->>'status' <> 'acknowledged'
    or public.service360_external_delivery(channel,digest,'ack',delivery,(lease->>'leaseToken')::uuid,'retry')->>'status' <> 'duplicate'
    or public.service360_external_delivery(channel,digest,'claim',null,null,null)->>'status' <> 'empty' then
    raise exception 'backoff or idempotent acknowledgement failed';
  end if;
  perform set_config('test.old_lease',lease->>'leaseToken',true);
end
$$;

reset role;
update public.service360_outbound_messages set available_at = now()-interval '1 second'
  where id='42000000-0000-4000-8000-000000000001';
set local role service_role;
do $$
declare
  channel constant uuid := '32000000-0000-4000-8000-000000000001';
  delivery constant uuid := '42000000-0000-4000-8000-000000000001';
  digest constant text := repeat('e',64);
  lease jsonb;
begin
  lease := public.service360_external_delivery(channel,digest,'claim',null,null,null);
  if lease->>'deliveryId' <> delivery::text or lease->>'attempt' <> '2'
    or lease->>'leaseToken' = current_setting('test.old_lease')
    or public.service360_external_delivery(channel,digest,'ack',delivery,current_setting('test.old_lease')::uuid,'sent')->>'status' <> 'conflict' then
    raise exception 'retry did not retain delivery ID and fence the stale lease';
  end if;
  if public.service360_external_delivery(channel,digest,'ack',delivery,(lease->>'leaseToken')::uuid,'sent')->>'status' <> 'acknowledged'
    or public.service360_external_delivery(channel,digest,'ack',delivery,(lease->>'leaseToken')::uuid,'sent')->>'status' <> 'duplicate' then
    raise exception 'successful acknowledgement was not idempotent';
  end if;
end
$$;
reset role;
do $$
begin
  if not exists(select 1 from public.service360_outbound_messages where id='42000000-0000-4000-8000-000000000001' and state='sent')
    or not exists(select 1 from public.service360_audit where entity_id='42000000-0000-4000-8000-000000000001' and changes->>'state'='sent') then
    raise exception 'confirmation or delivery audit missing';
  end if;
end
$$;

-- Model a worker that used its last lease and disappeared without acknowledgement.
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',current_setting('test.outbound_ticket')::uuid,
 '42000000-0000-4000-8000-000000000003','Last attempt fixture');
reset role;
update public.service360_outbound_messages set attempts=5, state='leased', lease_token=gen_random_uuid(),
 lease_until=now()-interval '1 second' where id='42000000-0000-4000-8000-000000000003';
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
begin
  if public.service360_external_delivery('32000000-0000-4000-8000-000000000001',
    repeat('e',64),'claim',null,null,null)->>'status' <> 'empty' then
    raise exception 'expired terminal lease was retried';
  end if;
end
$$;
reset role;
do $$
begin
  if not exists(select 1 from public.service360_outbound_messages where id='42000000-0000-4000-8000-000000000003' and state='failed')
    then raise exception 'expired terminal lease did not become visible as failed'; end if;
end
$$;
rollback;
