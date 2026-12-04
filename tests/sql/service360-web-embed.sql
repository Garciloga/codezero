begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.embed_chat',public.service360_configure_web(
  '30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','Embed chat','chat')::text,true);

do $$
declare
  channel uuid := current_setting('test.embed_chat')::uuid;
begin
  if public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,
    array['https://Shop.Example.com',' https://shop.example.com ','https://help.example.com:8443']) <> 'saved'
    then raise exception 'admin could not save embed origins'; end if;
  if (select web_embed_origins from public.service360_external_channels where id=channel)
    <> array['https://help.example.com:8443','https://shop.example.com']
    then raise exception 'embed origins were not normalized'; end if;
  if public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,
    array['https://help.example.com:8443','https://shop.example.com']) <> 'unchanged'
    then raise exception 'unchanged origins were rewritten'; end if;
  if public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,array['http://shop.example.com']) <> 'invalid'
    or public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,array['https://*.example.com']) <> 'invalid'
    or public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,array['https://shop.example.com/path']) <> 'invalid'
    or public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,array['https://a.io','https://b.io','https://c.io','https://d.io','https://e.io','https://f.io']) <> 'invalid'
    or public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',channel,array['https://x.io; script-src *']) <> 'invalid'
    then raise exception 'unsafe embed origin accepted'; end if;
  if (select count(*) from public.service360_audit where entity='service360_web_embed' and entity_id=channel::text) <> 1
    then raise exception 'embed configuration was not audited once'; end if;
  begin
    perform public.service360_web_embed(channel);
    raise exception 'authenticated caller read the embed lookup';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  begin
    perform public.service360_set_web_embed('30000000-0000-4000-8000-000000000001',
      current_setting('test.embed_chat')::uuid,array['https://evil.example.com']);
    raise exception 'foreign admin configured embed origins';
  exception when insufficient_privilege then null;
  end;
  if public.service360_set_web_embed('30000000-0000-4000-8000-000000000002',
    current_setting('test.embed_chat')::uuid,array['https://evil.example.com']) <> 'not_found'
    then raise exception 'channel of another organization was reachable'; end if;
end
$$;

reset role;
set local role service_role;
do $$
declare
  channel uuid := current_setting('test.embed_chat')::uuid;
begin
  if public.service360_web_embed(channel) <> array['https://help.example.com:8443','https://shop.example.com']
    then raise exception 'server could not read embed origins'; end if;
end
$$;
reset role;
update public.service360_external_channels set active=false where id=current_setting('test.embed_chat')::uuid;
set local role service_role;
do $$
begin
  if public.service360_web_embed(current_setting('test.embed_chat')::uuid) is not null
    then raise exception 'inactive channel still exposes embed origins'; end if;
end
$$;
rollback;
