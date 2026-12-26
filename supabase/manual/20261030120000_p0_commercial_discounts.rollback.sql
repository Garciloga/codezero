-- MANUAL rollback for 20261030120000_p0_commercial_discounts.sql.
-- Run only with release authorization and after exporting the three tables:
-- grants, events and reservations are audit history of commercial decisions.
-- Prefer disabling GARCILOGA_P0_DISCOUNT_CHECKOUT (code-level kill switch) over this file.
begin;
drop function if exists public.p0_discount_capture_checkout(uuid,uuid,text);
drop function if exists public.p0_discount_release_checkout(uuid,uuid);
drop function if exists public.p0_discount_reserve_checkout(uuid,uuid,uuid,text);
drop function if exists public.p0_discount_grant_revoke(uuid,uuid);
drop function if exists public.p0_discount_grant_create(uuid,uuid,text,uuid,uuid,text,integer,text,timestamptz,timestamptz,integer);
drop table if exists public.p0_discount_checkout_reservations;
drop table if exists public.p0_discount_grant_events;
drop table if exists public.p0_discount_grants;
commit;
