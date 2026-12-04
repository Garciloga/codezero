begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.widget_chat',public.service360_configure_web(
  '30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','Widget chat','chat')::text,true);
select set_config('test.widget_form',public.service360_configure_web(
  '30000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','Widget form','form')::text,true);

do $$
declare
  org uuid := '30000000-0000-4000-8000-000000000001';
  chat uuid := current_setting('test.widget_chat')::uuid;
  form uuid := current_setting('test.widget_form')::uuid;
begin
  if public.service360_save_widget(org,chat,'Ayuda','#ffcc00','bottom-left','Hola',true) <> 'saved' then raise exception 'admin could not save widget'; end if;
  if public.service360_save_widget(org,chat,'Ayuda 2','#ffcc00','bottom-left','Hola',true) <> 'saved' then raise exception 'admin could not update widget'; end if;
  if public.service360_save_widget(org,form,'Form','#ffcc00','bottom-left','',true) <> 'invalid' then raise exception 'form channel accepted a widget'; end if;
  if public.service360_save_widget(org,chat,'X','red','bottom-left','',true) <> 'invalid'
    or public.service360_save_widget(org,chat,'X','#000000','top','',true) <> 'invalid'
    or public.service360_save_widget(org,chat,' ','#000000','bottom-left','',true) <> 'invalid'
    or public.service360_save_widget(org,chat,'X','#000000','bottom-left',repeat('a',281),true) <> 'invalid' then
    raise exception 'invalid widget values were accepted';
  end if;
  if (select count(*) from public.service360_web_widgets where channel_id = chat) <> 1 then raise exception 'widget row not readable by admin'; end if;
  if (select count(*) from public.service360_audit where entity = 'service360_web_widgets' and entity_id = chat::text) <> 2 then raise exception 'widget changes were not audited'; end if;
  begin
    insert into public.service360_web_widgets(organization_id,channel_id,title) values (org,chat,'Direct');
    raise exception 'direct insert bypassed the RPC';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.service360_save_widget('30000000-0000-4000-8000-000000000001',current_setting('test.widget_chat')::uuid,'Foreign','#000000','bottom-left','',true) <> 'forbidden'
    then raise exception 'foreign admin changed a widget'; end if;
  if exists (select 1 from public.service360_web_widgets) then raise exception 'foreign admin read another organization widget'; end if;
end
$$;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
declare
  chat uuid := current_setting('test.widget_chat')::uuid;
  widget jsonb := public.service360_web(chat,'describe',null,null,null,null)->'widget';
begin
  if widget <> '{"title":"Ayuda 2","color":"#ffcc00","position":"bottom-left","welcome":"Hola"}'::jsonb then
    raise exception 'public widget description: %', widget;
  end if;
end
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_save_widget('30000000-0000-4000-8000-000000000001',current_setting('test.widget_chat')::uuid,'Ayuda 2','#ffcc00','bottom-left','Hola',false);
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
do $$
begin
  if public.service360_web(current_setting('test.widget_chat')::uuid,'describe',null,null,null,null) ? 'widget' then raise exception 'disabled widget was published'; end if;
end
$$;
rollback;
