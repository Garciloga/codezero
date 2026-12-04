begin;
set local role service_role;
do $$
declare
  ch constant uuid := '32000000-0000-4000-8000-000000000001';
  secret constant text := repeat('e',64);
  event constant text := 'resend:89000000-0000-4000-8000-000000000001';
  pdf constant text := encode(convert_to('%PDF-1.4 attachment test','UTF8'),'base64');
begin
  if public.service360_resend_receive(ch,secret,event,'email:'||repeat('9',32),null,repeat('a',64),repeat('a',80),
    null,null,'Factura','[PDF]') <> 'accepted' then raise exception 'attachment-only message was not accepted'; end if;
  if public.service360_store_inbound_attachment(ch,repeat('d',64),event,'89100000-0000-4000-8000-000000000001','a.pdf',pdf) <> 'unauthorized'
    then raise exception 'wrong digest stored an attachment'; end if;
  if public.service360_store_inbound_attachment(ch,secret,event,'89100000-0000-4000-8000-000000000001','a.pdf',pdf) <> 'stored'
    or public.service360_store_inbound_attachment(ch,secret,event,'89100000-0000-4000-8000-000000000001','a.pdf',pdf) <> 'duplicate'
    or public.service360_store_inbound_attachment(ch,secret,event,'89100000-0000-4000-8000-000000000001','b.pdf',pdf) <> 'conflict'
    then raise exception 'attachment idempotence failed'; end if;
  if public.service360_store_inbound_attachment(ch,secret,event,'89100000-0000-4000-8000-000000000002','x.pdf',
    encode(convert_to('<html>not a pdf</html>','UTF8'),'base64')) <> 'invalid'
    or public.service360_store_inbound_attachment(ch,secret,event,'89100000-0000-4000-8000-000000000003','x.exe',pdf) <> 'invalid'
    then raise exception 'non-PDF attachment accepted'; end if;
  if public.service360_store_inbound_attachment(ch,secret,'resend:89000000-0000-4000-8000-000000000999',
    '89100000-0000-4000-8000-000000000004','a.pdf',pdf) <> 'not_found' then raise exception 'orphan attachment accepted'; end if;
end
$$;

reset role;
select set_config('test.attach_ticket',(select ticket_id::text from public.service360_inbound_messages
  where event_id='resend:89000000-0000-4000-8000-000000000001'),true);
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
begin
  if (select count(*) from public.service360_list_inbound_attachments('30000000-0000-4000-8000-000000000001',
    current_setting('test.attach_ticket')::uuid)) <> 1 then raise exception 'staff could not list the attachment'; end if;
  if (select payload from public.service360_read_inbound_attachment('30000000-0000-4000-8000-000000000001',
    current_setting('test.attach_ticket')::uuid,'32000000-0000-4000-8000-000000000001',
    'resend:89000000-0000-4000-8000-000000000001','89100000-0000-4000-8000-000000000001')) is null
    then raise exception 'staff could not read the attachment'; end if;
  if public.service360_set_attachment_retention('30000000-0000-4000-8000-000000000001',10) <> 'invalid'
    or public.service360_set_attachment_retention('30000000-0000-4000-8000-000000000001',30) <> 'saved'
    or public.service360_set_attachment_retention('30000000-0000-4000-8000-000000000001',30) <> 'unchanged'
    then raise exception 'retention validation failed'; end if;
  if public.service360_purge_attachments_now('30000000-0000-4000-8000-000000000001') <> 0
    then raise exception 'recent attachment was purged'; end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if (select count(*) from public.service360_list_inbound_attachments('30000000-0000-4000-8000-000000000001',
    current_setting('test.attach_ticket')::uuid)) <> 0 then raise exception 'foreign admin listed attachments'; end if;
  if exists(select 1 from public.service360_attachment_retention where organization_id='30000000-0000-4000-8000-000000000001')
    then raise exception 'foreign admin read retention'; end if;
  begin
    perform public.service360_set_attachment_retention('30000000-0000-4000-8000-000000000001',3650);
    raise exception 'foreign admin changed retention';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_purge_attachments_now('30000000-0000-4000-8000-000000000001');
    raise exception 'foreign admin purged attachments';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
update codezero_private.service360_inbound_attachments set created_at = clock_timestamp() - interval '31 days'
  where event_id='resend:89000000-0000-4000-8000-000000000001';
do $$
begin
  if codezero_private.service360_purge_attachments() <> 1 then raise exception 'expired attachment was not purged'; end if;
  if exists(select 1 from codezero_private.service360_inbound_attachments where event_id='resend:89000000-0000-4000-8000-000000000001')
    then raise exception 'expired attachment still stored'; end if;
  if not exists(select 1 from public.service360_inbound_messages where event_id='resend:89000000-0000-4000-8000-000000000001')
    then raise exception 'purge removed the message'; end if;
  if (select count(*) from public.service360_audit where entity='service360_inbound_attachments' and action='DELETE') <> 1
    or (select count(*) from public.service360_audit where entity='service360_attachment_retention') <> 1
    then raise exception 'retention was not audited'; end if;
end
$$;
rollback;
