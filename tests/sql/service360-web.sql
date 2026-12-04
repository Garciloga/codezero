begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
update public.service360_brands set web_theme='ocean'
where (organization_id,id)=('30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001');
select set_config('test.web_chat',public.service360_configure_web(
  '30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','Brand A chat','chat')::text,true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select set_config('test.web_form',public.service360_configure_web(
  '30000000-0000-4000-8000-000000000002','31000000-0000-4000-8000-000000000002','Brand B forms','form')::text,true);

do $$
begin
  update public.service360_brands set web_theme='plum'
    where (organization_id,id)=('30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001');
  if found then raise exception 'Foreign admin updated a brand theme'; end if;
  begin
    perform public.service360_configure_web('30000000-0000-4000-8000-000000000001',
      '31000000-0000-4000-8000-000000000001','Forbidden','chat');
    raise exception 'foreign admin published a web channel';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_web(current_setting('test.web_chat')::uuid,'describe',null,null,null,null);
    raise exception 'authenticated caller could invoke privileged web RPC';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare
  chat uuid := current_setting('test.web_chat')::uuid;
  form uuid := current_setting('test.web_form')::uuid;
  visitor text := repeat('a',64);
  request_id uuid := '42000000-0000-4000-8000-000000000401';
  next_id uuid := '42000000-0000-4000-8000-000000000402';
  result jsonb;
begin
  if public.service360_web(chat,'describe',null,null,null,null) <>
    '{"status":"available","kind":"chat","name":"Brand A chat","theme":"ocean"}'::jsonb then raise exception 'public channel description'; end if;
  if public.service360_web('32000000-0000-4000-8000-000000000001','describe',null,null,null,null)->>'status' <> 'unavailable'
    then raise exception 'generic channel was publicly enabled'; end if;
  if public.service360_web(form,'describe',null,null,null,null)->>'theme' is distinct from 'emerald'
    then raise exception 'Default theme or brand scoping was lost'; end if;
  result := public.service360_web(chat,'send',visitor,request_id,'Private ticket','Private text');
  if result <> '{"status":"accepted"}'::jsonb
    or public.service360_web(chat,'send',visitor,request_id,'Private ticket','Private text')->>'status' <> 'duplicate'
    or public.service360_web(chat,'send',visitor,request_id,'Private ticket','Modified')->>'status' <> 'conflict'
    or public.service360_web(chat,'send',visitor,next_id,'','Follow-up')->>'status' <> 'accepted' then
    raise exception 'chat failed to persist, scope or deduplicate visitor messages: %',result;
  end if;
  if public.service360_web(form,'read',visitor,null,null,null)->>'status' <> 'empty'
    or public.service360_web(chat,'read',repeat('b',64),null,null,null)->>'status' <> 'empty' then
    raise exception 'a foreign channel or visitor could read a chat';
  end if;
  if public.service360_web(form,'send',visitor,request_id,'Public form','Form text')->>'status' <> 'accepted'
    or public.service360_web(form,'send',visitor,next_id,'Public form','Extra')->>'status' <> 'conflict' then
    raise exception 'form did not fence the single submission';
  end if;
end
$$;

reset role;
select set_config('test.web_ticket',id::text,true) from public.service360_tickets where subject='Private ticket';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',current_setting('test.web_ticket')::uuid,
  '42000000-0000-4000-8000-000000000403','Agent reply');
insert into public.service360_notes(organization_id,ticket_id,body) values (
  '30000000-0000-4000-8000-000000000001',current_setting('test.web_ticket')::uuid,'Secret note');

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare
  chat uuid := current_setting('test.web_chat')::uuid;
  form uuid := current_setting('test.web_form')::uuid;
  result jsonb;
begin
  result := public.service360_web(chat,'read',repeat('a',64),null,null,null);
  if result->>'status' <> 'conversation' or result->'replies'->0->>'body' <> 'Agent reply'
    or jsonb_array_length(result->'incoming') <> 2 or result::text like '%Secret note%' then
    raise exception 'inconsistent public conversation: %',result;
  end if;
  result := public.service360_web(form,'read',repeat('a',64),null,null,null);
  if result->'incoming'->0->>'body' <> 'Form text' or result->'replies' <> '[]'::jsonb then
    raise exception 'cross-organization outbound reply';
  end if;
end
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.service360_outbound_messages
      where id='42000000-0000-4000-8000-000000000403' and state='sent') then
    raise exception 'reply served to the visitor was not marked sent';
  end if;
end
$$;

insert into public.api_rate_limits(bucket_key,bucket_start,request_count)
  values ('service360:web:read:' || current_setting('test.web_chat') || ':' || repeat('a',64),
    date_trunc('minute',statement_timestamp()),12)
  on conflict (bucket_key,bucket_start) do update set request_count=12;
set local role service_role;
do $$
begin
  if public.service360_web(current_setting('test.web_chat')::uuid,'read',repeat('a',64),null,null,null)->>'status'
    <> 'rate_limited' then raise exception 'public transcript poll quota not enforced'; end if;
end
$$;
reset role;
set local session_replication_role = replica;
update public.service360_tickets set created_at=statement_timestamp()-interval '8 days'
  where id=current_setting('test.web_ticket')::uuid;
set local session_replication_role = origin;
set local role service_role;
do $$
declare
  chat uuid := current_setting('test.web_chat')::uuid;
begin
  if public.service360_web(chat,'read',repeat('a',64),null,null,null)->>'status' <> 'expired'
    or public.service360_web(chat,'send',repeat('a',64),'42000000-0000-4000-8000-000000000410','','Expired reply')->>'status' <> 'expired'
    then raise exception 'anonymous browser capability did not expire'; end if;
end
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
begin
  begin
    perform public.service360_configure_channel('30000000-0000-4000-8000-000000000001',
      current_setting('test.web_chat')::uuid,null,null,repeat('2',64));
    raise exception 'known integration key attached to public channel';
  exception when insufficient_privilege then null;
  end;
end
$$;
select public.service360_configure_channel('30000000-0000-4000-8000-000000000001',
  current_setting('test.web_chat')::uuid,null,null,null);
set local role service_role;
do $$
begin
  if public.service360_web(current_setting('test.web_chat')::uuid,'read',repeat('a',64),null,null,null)->>'status'
    <> 'unavailable' then raise exception 'web revocation did not take effect'; end if;
end
$$;
rollback;
