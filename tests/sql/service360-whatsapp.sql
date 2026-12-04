begin;
set local role service_role;
do $$
declare
  c constant uuid := '32000000-0000-4000-8000-000000000001';
  digest constant text := repeat('e',64);
  now_at timestamptz := clock_timestamp();
begin
  if public.service360_whatsapp_receive(c,repeat('d',64),'2031','wa:'||repeat('a',64),
    'wa:'||repeat('b',64),repeat('x',64),'Hello',now_at) <> 'unauthorized' then
    raise exception 'wrong account received a WhatsApp message';
  end if;
  if public.service360_whatsapp_receive(c,digest,'2031','wa:'||repeat('a',64),
    'wa:'||repeat('b',64),repeat('x',64),'Hello',now_at) <> 'accepted'
    or public.service360_whatsapp_receive(c,digest,'2031','wa:'||repeat('a',64),
    'wa:'||repeat('b',64),repeat('y',64),'Hello',now_at) <> 'duplicate' then
    raise exception 'WhatsApp event retry was not idempotent';
  end if;
  if public.service360_whatsapp_receive(c,digest,'2032','wa:'||repeat('f',64),
    'wa:'||repeat('b',64),repeat('x',64),'Different phone',now_at) <> 'conflict' then
    raise exception 'WhatsApp thread changed to a different business number';
  end if;
  if public.service360_whatsapp_receive(c,digest,'2031','wa:'||repeat('c',64),
    'wa:'||repeat('d',64),repeat('x',64),'Old message',now_at-interval '25 hours') <> 'accepted' then
    raise exception 'old inbound was not preserved';
  end if;
end
$$;
reset role;
select set_config('test.whatsapp_ticket',id::text,true) from public.service360_tickets where description='Hello';
select set_config('test.whatsapp_old_ticket',id::text,true) from public.service360_tickets where description='Old message';
do $$
begin
  if (select count(*) from public.service360_whatsapp_threads) <> 2
    or (select count(*) from public.service360_inbound_messages where event_id='wa:'||repeat('a',64)) <> 1 then
    raise exception 'WhatsApp routing or deduplication was not persisted';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
begin
  begin
    perform encrypted_recipient from public.service360_whatsapp_threads;
    raise exception 'tenant role obtained routing secrets';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_whatsapp_receipt('32000000-0000-4000-8000-000000000001',repeat('e',64),repeat('f',64),'read',now());
    raise exception 'tenant role forged a WhatsApp receipt through the data API';
  exception when insufficient_privilege then null;
  end;
end
$$;
select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',current_setting('test.whatsapp_ticket')::uuid,
  '42000000-0000-4000-8000-000000000201','Reply');
select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',current_setting('test.whatsapp_old_ticket')::uuid,
  '42000000-0000-4000-8000-000000000202','Outside window');

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare
  c constant uuid := '32000000-0000-4000-8000-000000000001';
  id constant uuid := '42000000-0000-4000-8000-000000000201';
  digest constant text := repeat('e',64);
  hash constant text := repeat('f',64);
  lease uuid;
  result jsonb;
begin
  result := public.service360_external_delivery(c,digest,'claim',null,null,null);
  lease := (result->>'leaseToken')::uuid;
  if result->>'deliveryId' <> id::text or lease is null then raise exception 'WhatsApp lease missing'; end if;
  if public.service360_whatsapp_prepare(c,digest,'9999',id,lease)->>'status' <> 'unavailable' then
    raise exception 'wrong provider number prepared delivery';
  end if;
  result := public.service360_whatsapp_prepare(c,digest,'2031',id,lease);
  if result->>'status' <> 'reserved' or result->>'encryptedRecipient' <> repeat('x',64) then
    raise exception 'reservation did not obtain encrypted routing data: %',result;
  end if;
  if public.service360_whatsapp_prepare(c,digest,'2031',id,lease)->>'status' <> 'uncertain' then
    raise exception 'unconfirmed reply could be sent again';
  end if;
  if public.service360_whatsapp_receipt(c,digest,hash,'delivered',clock_timestamp()) <> 'recorded'
    or public.service360_whatsapp_receipt(c,digest,hash,'sent',clock_timestamp()) <> 'duplicate' then
    raise exception 'buffered or out-of-order WhatsApp receipt mishandled';
  end if;
  if public.service360_whatsapp_finish(c,digest,id,lease,'accepted',hash) <> 'recorded'
    or public.service360_whatsapp_finish(c,digest,id,lease,'accepted',hash) <> 'recorded'
    or public.service360_whatsapp_finish(c,digest,id,lease,'retry',null) <> 'conflict' then
    raise exception 'final WhatsApp outcome not fenced or idempotent';
  end if;
  if public.service360_external_delivery(c,digest,'ack',id,lease,'sent')->>'status' <> 'acknowledged' then
    raise exception 'accepted WhatsApp message did not close its lease';
  end if;
  if public.service360_whatsapp_receipt(c,digest,hash,'read',clock_timestamp()) <> 'recorded' then
    raise exception 'read receipt failed';
  end if;
  result := public.service360_external_delivery(c,digest,'claim',null,null,null);
  if result->>'deliveryId' <> '42000000-0000-4000-8000-000000000202'
    or public.service360_whatsapp_prepare(c,digest,'2031',(result->>'deliveryId')::uuid,(result->>'leaseToken')::uuid)->>'status' <> 'unavailable' then
    raise exception 'send permitted outside the 24-hour user-initiated window';
  end if;
end
$$;
reset role;
do $$
begin
  if not exists(select 1 from public.service360_outbound_messages where id='42000000-0000-4000-8000-000000000201'
      and state='sent' and whatsapp_state='read') then
    raise exception 'route or final WhatsApp provider delivery state missing';
  end if;
  if exists(select 1 from public.service360_whatsapp_dispatch where delivery_id='42000000-0000-4000-8000-000000000202') then
    raise exception 'disallowed send created a Meta dispatch';
  end if;
end
$$;
rollback;
