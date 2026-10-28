do $reconcile$
declare t record;
begin
 if to_regclass('public.eco_network_guild_members') is null then raise exception 'Missing network guild membership'; end if;
 if not exists(select 1 from pg_attribute where attrelid='public.eco_posts'::regclass and attname='author_org' and attnotnull) then raise exception 'Missing author organization'; end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'eco_%' and c.relkind='r' and not c.relrowsecurity) then raise exception 'Eco table without RLS'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'eco_%' and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or not has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'Unsafe public Eco RPC ACL'; end if;
 if has_table_privilege('authenticated','public.eco_network_guild_members','SELECT') then raise exception 'Network membership exposed'; end if;
 if exists(select 1 from public.eco_module_settings where enabled) then raise exception 'Modules unexpectedly enabled'; end if;
 if not exists(select 1 from public.ops_schedules where kind='eco.daily' and not enabled) then raise exception 'Eco schedule must remain disabled'; end if;
 if to_regprocedure('public.eco_daily(timestamp with time zone)') is null or to_regprocedure('public.eco_daily(timestamp with time zone,text,text)') is not null then raise exception 'Daily signature changed outside allowed scope'; end if;
 if to_regprocedure('public.eco_pulse_set_preferences(uuid,integer,integer)') is null then raise exception 'Pulse preferences signature missing'; end if;
 if position('NOT_ATTENDED' in pg_get_functiondef('public.eco_record_progress(uuid,uuid,uuid,text,numeric,jsonb,text,uuid)'::regprocedure))=0 then raise exception 'Live attendance validation missing'; end if;
 if position('revoked_at=now()' in pg_get_functiondef('public.eco_portal_member(uuid,uuid,uuid,uuid,uuid,boolean)'::regprocedure))=0 then raise exception 'Partner offline revocation missing'; end if;
 if not exists(select 1 from storage.buckets where id='eco-assets' and not public and file_size_limit=4194304) then raise exception 'Asset bucket must remain private'; end if;
end $reconcile$;
