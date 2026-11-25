begin;
do $$
declare n int:=0;
begin
 if (select count(*) from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and c.relname like 'inventory_%')<>33 then raise exception 'unexpected inventory table count';end if;n:=n+1;
 if exists(select 1 from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and c.relname like 'inventory_%' and not c.relrowsecurity) then raise exception 'inventory table without RLS';end if;n:=n+1;
 if exists(select 1 from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and c.relname like 'inventory_%' and (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE') or has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE'))) then raise exception 'direct inventory table privilege';end if;n:=n+1;
 if (select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in ('public','codezero_private') and p.proname like 'inventory_%')<>110 then raise exception 'unexpected inventory function count';end if;n:=n+1;
 if exists(select 1 from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname in ('public','codezero_private') and p.proname like 'inventory_%' and has_function_privilege('anon',p.oid,'EXECUTE')) then raise exception 'anonymous inventory function';end if;n:=n+1;
 if exists(select 1 from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname like 'inventory_%' and p.prosecdef) then raise exception 'public definer function';end if;n:=n+1;
 if exists(select 1 from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='codezero_private' and p.proname like 'inventory_%' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'],false)) then raise exception 'private definer search_path not empty';end if;n:=n+1;
 if (select count(*) from pg_trigger where not tgisinternal and tgenabled='O' and tgname in ('inventory_asset_documents_immutable','inventory_asset_incidents_guard','inventory_settings_audit_immutable','inventory_grants_audit','inventory_locations_audit','inventory_reorder_audit','inventory_settings_audit_trg'))<>7 then raise exception 'base audit triggers missing or disabled';end if;n:=n+1;
 if (select count(*) from pg_indexes where schemaname='public' and indexname in ('inventory_asset_documents_asset_idx','inventory_asset_documents_signer_idx','inventory_asset_incidents_open_idx','inventory_asset_incidents_asset_idx','inventory_settings_audit_idx'))<>5 then raise exception 'base indexes missing';end if;n:=n+1;
 if (select count(*) from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and c.relname in ('inventory_asset_documents','inventory_asset_incidents','inventory_settings_audit','inventory_settings'))<>4 then raise exception 'base tables missing';end if;n:=n+1;
 if n<>10 then raise exception 'unexpected assertion count %',n;end if;
end $$;
rollback;
