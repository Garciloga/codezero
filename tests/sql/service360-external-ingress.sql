-- This fixture lives exclusively in the disposable database created by the test runner.
insert into public.organizations (id,name) values
 ('30000000-0000-4000-8000-000000000001','External fixture A'),
 ('30000000-0000-4000-8000-000000000002','External fixture B');
insert into public.profiles(id,status,role) values
 ('20000000-0000-4000-8000-000000000001','active','learner'),
 ('20000000-0000-4000-8000-000000000002','active','learner'),
 ('20000000-0000-4000-8000-000000000003','active','learner');
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','External A admin','admin'),
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','External A agent','learner'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','External B admin','admin');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
 select id,'service_360',0,now()+interval '1 day',array['fixture']
 from public.organizations where id::text like '30000000-%';
insert into public.service360_brands(organization_id,id,name) values
 ('30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','Brand A'),
 ('30000000-0000-4000-8000-000000000002','31000000-0000-4000-8000-000000000002','Brand B');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.channel_a', public.service360_configure_channel(
 '30000000-0000-4000-8000-000000000001',null,'31000000-0000-4000-8000-000000000001','Account A',repeat('a',64))::text,true);

do $$
begin
  begin
    perform credential_digest from public.service360_external_channels;
    raise exception 'channel credential digest leaked to tenant user';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_receive_external(current_setting('test.channel_a')::uuid,repeat('a',64),'event','thread','Subject','Body');
    raise exception 'tenant role reached privileged ingress';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_configure_channel('30000000-0000-4000-8000-000000000001',null,
      '31000000-0000-4000-8000-000000000002','Cross-tenant brand',repeat('d',64));
    raise exception 'tenant role assigned a foreign brand to an account';
  exception when foreign_key_violation then null;
  end;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
  begin
    perform public.service360_configure_channel('30000000-0000-4000-8000-000000000001',null,
      '31000000-0000-4000-8000-000000000001','Agent cannot provision',repeat('d',64));
    raise exception 'non-admin provisioned a channel';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select set_config('test.channel_b', public.service360_configure_channel(
 '30000000-0000-4000-8000-000000000002',null,'31000000-0000-4000-8000-000000000002','Account B',repeat('b',64))::text,true);
select set_config('request.jwt.claim.sub','',true);
set local role service_role;

do $$
declare
  a uuid := current_setting('test.channel_a')::uuid;
  b uuid := current_setting('test.channel_b')::uuid;
  result jsonb;
  target text;
begin
  if public.service360_receive_external(a,repeat('b',64),'event','thread','Subject','Body')->>'status' <> 'unauthorized' then
    raise exception 'cross-channel credential admitted';
  end if;
  result := public.service360_receive_external(a,repeat('a',64),'event','thread','Subject','Body');
  if result->>'status' <> 'accepted' then raise exception 'first event failed: %', result; end if;
  target := result->>'ticketId';
  if public.service360_receive_external(a,repeat('a',64),'event','thread','Subject','Body')
    is distinct from jsonb_build_object('status','duplicate','ticketId',target) then
    raise exception 'identical retry did not resolve to the same ticket';
  end if;
  if public.service360_receive_external(a,repeat('a',64),'event','thread','Subject','Other')->>'status' <> 'conflict' then
    raise exception 'changed retry was accepted';
  end if;
  if public.service360_receive_external(a,repeat('a',64),'event-2','thread','Subject','Second')
    is distinct from jsonb_build_object('status','accepted','ticketId',target) then
    raise exception 'subsequent event did not append to the thread';
  end if;
  result := public.service360_receive_external(b,repeat('b',64),'event','thread','Subject B','Body B');
  if result->>'status' <> 'accepted' or result->>'ticketId' = target then raise exception 'cross-tenant IDs collided'; end if;
  perform set_config('test.ticket_a',target,true);
  for n in 3..120 loop
    result := public.service360_receive_external(a,repeat('a',64),'event-'||n,'thread','Subject','More');
    if result->>'status' <> 'accepted' then raise exception 'quota exhausted prematurely at %', n; end if;
  end loop;
  if public.service360_receive_external(a,repeat('a',64),'event-121','thread','Subject','More')->>'status' <> 'rate_limited'
    or public.service360_receive_external(a,repeat('a',64),'event','thread','Subject','Body')->>'status' <> 'duplicate' then
    raise exception 'incorrect ingress quota or retry treatment';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists (select event_id from public.service360_inbound_messages where ticket_id = current_setting('test.ticket_a')::uuid)
    or exists (select id from public.service360_external_channels where id = current_setting('test.channel_a')::uuid) then
    raise exception 'other organization can read the channel or its conversations';
  end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
begin
  if not exists(select 1 from public.service360_tickets where id = current_setting('test.ticket_a')::uuid
    and created_by is null and revision = 120 and external_channel_id = current_setting('test.channel_a')::uuid)
    or (select count(event_id) from public.service360_inbound_messages where ticket_id = current_setting('test.ticket_a')::uuid) <> 120 then
    raise exception 'incomplete ticket, revisions or message history';
  end if;
end
$$;
select public.service360_configure_channel('30000000-0000-4000-8000-000000000001',current_setting('test.channel_a')::uuid,null,null,repeat('c',64));
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
begin
  if public.service360_receive_external(current_setting('test.channel_a')::uuid,repeat('a',64),'event','thread','Subject','Body')->>'status' <> 'unauthorized'
    or public.service360_receive_external(current_setting('test.channel_a')::uuid,repeat('c',64),'event','thread','Subject','Body')->>'status' <> 'duplicate' then
    raise exception 'credential rotation did not replace the credential';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_configure_channel('30000000-0000-4000-8000-000000000001',current_setting('test.channel_a')::uuid,null,null,null);
reset role;
update public.organization_module_entitlements set valid_until=now()-interval '1 day'
  where organization_id='30000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
begin
  if public.service360_receive_external(current_setting('test.channel_a')::uuid,repeat('c',64),'event','thread','Subject','Body')->>'status' <> 'unauthorized'
    or public.service360_receive_external(current_setting('test.channel_b')::uuid,repeat('b',64),'event','thread','Subject B','Body B')->>'status' <> 'unauthorized' then
    raise exception 'revoked or unlicensed account still ingests';
  end if;
end
$$;
rollback;

insert into public.service360_external_channels (organization_id,id,brand_id,name,credential_digest) values
 ('30000000-0000-4000-8000-000000000001','32000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','Concurrency fixture',repeat('e',64));
