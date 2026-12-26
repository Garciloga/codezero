begin;
set local role service_role;
do $$
declare
  ch constant uuid := '32000000-0000-4000-8000-000000000001';
  secret constant text := repeat('e',64);
  sender constant text := repeat('a',64);
  ref constant text := repeat('b',64);
  thread constant text := 'email:'||repeat('1',32);
begin
  if public.service360_resend_receive(ch,repeat('d',64),'resend:88000000-0000-4000-8000-000000000001',
    thread,null,sender,repeat('a',80),ref,null,'Subject','First') <> 'unauthorized' then
    raise exception 'wrong account durably accepted a Resend message';
  end if;
  if public.service360_resend_receive(ch,secret,'resend:88000000-0000-4000-8000-000000000001',
    thread,null,sender,repeat('a',80),ref,null,'Subject','First') <> 'accepted'
  or public.service360_resend_receive(ch,secret,'resend:88000000-0000-4000-8000-000000000001',
    thread,null,sender,repeat('e',80),ref,null,'Subject','First') <> 'duplicate' then
    raise exception 'Resend event was not deduplicated';
  end if;
  if public.service360_resend_receive(ch,secret,'resend:88000000-0000-4000-8000-000000000002',
    'email:'||repeat('2',32),thread,repeat('c',64),repeat('a',80),null,null,'Subject','Spoofed alias') <> 'ignored' then
    raise exception 'foreign sender was allowed to attach to a Resend alias';
  end if;
  if public.service360_resend_receive(ch,secret,'resend:88000000-0000-4000-8000-000000000003',
    'email:'||repeat('3',32),null,sender,repeat('a',80),null,array[ref],'Re: Subject','Genuine reference') <> 'accepted'
  or public.service360_resend_receive(ch,secret,'resend:88000000-0000-4000-8000-000000000004',
    'email:'||repeat('4',32),null,repeat('c',64),repeat('a',80),null,array[ref],'Re: Subject','Foreign reference') <> 'accepted'
  or public.service360_resend_receive(ch,secret,'resend:88000000-0000-4000-8000-000000000005',
    'email:'||repeat('5',32),thread,sender,repeat('a',80),null,null,'Re: Subject','Genuine alias') <> 'accepted' then
    raise exception 'Resend reference or alias did not resolve';
  end if;
end
$$;

reset role;
select set_config('test.resend_ticket',id::text,true) from public.service360_tickets where description='First' and subject='Subject';
do $$
begin
  if (select count(*) from public.service360_resend_threads) <> 2
    or (select count(*) from public.service360_inbound_messages where ticket_id=current_setting('test.resend_ticket')::uuid) <> 3
    or exists(select 1 from public.service360_inbound_messages where body='Foreign reference'
      and ticket_id=current_setting('test.resend_ticket')::uuid) then
    raise exception 'Resend thread boundaries were not persisted';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
begin
  begin
    perform envelope from public.service360_resend_threads;
    raise exception 'tenant read the raw Resend routing envelope';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_resend_receipt('32000000-0000-4000-8000-000000000001',repeat('e',64),
      '42000000-0000-4000-8000-000000000301',repeat('f',64),'delivered',null);
    raise exception 'tenant forged a provider receipt';
  exception when insufficient_privilege then null;
  end;
end
$$;
select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',current_setting('test.resend_ticket')::uuid,
  '42000000-0000-4000-8000-000000000301','Reply email');
select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',current_setting('test.resend_ticket')::uuid,
  '42000000-0000-4000-8000-000000000302','Must be suppressed');

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare
  ch constant uuid := '32000000-0000-4000-8000-000000000001';
  secret constant text := repeat('e',64);
  id constant uuid := '42000000-0000-4000-8000-000000000301';
  lease uuid;
  receipt_message constant text := repeat('8',64);
  hash constant text := repeat('f',64);
  result jsonb;
begin
  result := public.service360_external_delivery(ch,secret,'claim',null,null,null);
  lease := (result->>'leaseToken')::uuid;
  if result->>'deliveryId' <> id::text or lease is null then raise exception 'Resend lease was not issued'; end if;
  result := public.service360_resend_prepare(ch,secret,id,lease,'support@qa.example.test','reply@qa.example.test');
  if result->>'status' <> 'reserved' or result->>'threadId' <> 'email:'||repeat('1',32) then raise exception 'Resend routing missing'; end if;
  if public.service360_resend_prepare(ch,secret,id,lease,'support@qa.example.test','other@qa.example.test')->>'status' <> 'unavailable' then
    raise exception 'send profile drift was permitted inside an idempotency window';
  end if;
  if public.service360_resend_receipt(ch,secret,id,hash,'delivered',receipt_message) <> 'recorded'
    or public.service360_resend_receipt(ch,secret,id,hash,'sent',receipt_message) <> 'duplicate'
    or public.service360_resend_receipt(ch,secret,id,repeat('e',64),'bounced',null) <> 'ignored'
    or public.service360_resend_finish(ch,secret,id,lease,hash) <> 'recorded'
    or public.service360_external_delivery(ch,secret,'ack',id,lease,'sent')->>'status' <> 'acknowledged'
    or public.service360_resend_receipt(ch,secret,id,hash,'complained',null) <> 'recorded' then
    raise exception 'Resend receipt lifecycle did not preserve binding and state precedence';
  end if;
  result := public.service360_external_delivery(ch,secret,'claim',null,null,null);
  if result->>'deliveryId' <> '42000000-0000-4000-8000-000000000302'
    or public.service360_resend_prepare(ch,secret,(result->>'deliveryId')::uuid,(result->>'leaseToken')::uuid,
      'support@qa.example.test','reply@qa.example.test')->>'status' <> 'suppressed' then
    raise exception 'sender complaint did not suppress further replies';
  end if;
end
$$;
reset role;
do $$
begin
  if not exists(select 1 from public.service360_outbound_messages where id='42000000-0000-4000-8000-000000000301'
      and state='sent' and resend_state='complained') then raise exception 'outbound provider state missing'; end if;
  if not exists(select 1 from public.service360_resend_references where message_hash=repeat('8',64)
      and thread_id='email:'||repeat('1',32)) then raise exception 'outgoing RFC reference missing'; end if;
end
$$;
rollback;
