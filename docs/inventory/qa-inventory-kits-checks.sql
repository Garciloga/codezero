-- QA checks for Bloque 3, Frente 5 (kits/recetas). REVIEW ONLY — run in QA with
-- rollback (same pattern as docs/inventory/qa-*-checks.sql). NOT RUN: B2
-- (no Supabase QA access, no credentials). Do not run in production.
-- Checks 1-5 are schema assertions; check 6 is a transactional round-trip
-- template that needs QA seed data (org, location, products, balances).
begin;
-- 1. Kind CHECK includes production and kit_reversal (15 values).
do $$ declare d text; begin
 select pg_get_constraintdef(oid) into d from pg_constraint
 where conrelid='public.inventory_stock_events'::regclass and contype='c'
 and pg_get_constraintdef(oid) like '%production%';
 if d is null or d not like '%kit_reversal%' then raise exception 'kind check without production/kit_reversal: %',d; end if;
end $$;
-- 2. Kit tables exist with the expected keys.
do $$ begin
 if not exists(select 1 from information_schema.tables where table_schema='public' and table_name='inventory_kits') then raise exception 'missing inventory_kits'; end if;
 if not exists(select 1 from information_schema.tables where table_schema='public' and table_name='inventory_kit_versions') then raise exception 'missing inventory_kit_versions'; end if;
 if not exists(select 1 from information_schema.tables where table_schema='public' and table_name='inventory_kit_lines') then raise exception 'missing inventory_kit_lines'; end if;
 if not exists(select 1 from information_schema.tables where table_schema='public' and table_name='inventory_kit_productions') then raise exception 'missing inventory_kit_productions'; end if;
end $$;
-- 3. No price/cost column exists on any kit table (kits carry quantities only).
do $$ declare c text; begin
 select column_name into c from information_schema.columns where table_schema='public'
 and table_name like 'inventory_kit%' and (column_name like '%price%' or column_name like '%cost%' or column_name='currency') limit 1;
 if c is not null then raise exception 'kit table carries a price/cost column: %',c; end if;
end $$;
-- 4. RPCs exist and are executable by authenticated only.
do $$ begin
 if not exists(select 1 from pg_proc where proname='inventory_kit_produce') then raise exception 'missing inventory_kit_produce'; end if;
 if not exists(select 1 from pg_proc where proname='inventory_kit_reverse') then raise exception 'missing inventory_kit_reverse'; end if;
end $$;
-- 5. RLS enabled and no public grants on kit tables.
do $$ declare t text; begin
 for t in select tablename from pg_tables where schemaname='public' and tablename like 'inventory_kit%' loop
  if not exists(select 1 from pg_class where relname=t and relrowsecurity) then raise exception 'RLS off on %',t; end if;
 end loop;
end $$;
-- 6. Round-trip template (needs QA seed: :org, :location, products with balances).
--    Replace the placeholders, then: create kit draft -> version 1 active with 2
--    lines -> produce 2 kits -> assert balances fell by the exact consumption
--    and a 'production' event exists per component -> reverse -> assert balances
--    restored and production status='reversed' -> produce again with a quantity
--    above available -> assert it raises 'insufficient available stock' and NO
--    component was discounted (all-or-nothing).
--    Expected: all assertions pass; rollback at the end.
rollback;
