#!/usr/bin/env bash
# Disposable PostgreSQL check for 20261030120000_p0_commercial_discounts.sql.
# Usage: PGHOST=... PGPORT=... PGUSER=... scripts/p0-commercial-discounts-db-check.sh  (NEVER a shared DB)
set -euo pipefail
[[ "${P0_DISPOSABLE_DB:-}" == "1" ]] || { echo "Set P0_DISPOSABLE_DB=1 to confirm the target is disposable"; exit 2; }
export PGOPTIONS='-c client_min_messages=warning'
db=p0_discount_check_$$; psql -qc "create database $db"; P="psql -d $db -v ON_ERROR_STOP=1 -qtA"
$P <<'SQL'
create extension if not exists pgcrypto;
create schema auth; create table auth.users(id uuid primary key);
do $$ begin if not exists(select from pg_roles where rolname='anon') then create role anon; create role authenticated; create role service_role; end if; end $$;
create table public.profiles(id uuid primary key references auth.users, role text, status text, deleted_at timestamptz, plan_name text);
create table public.organizations(id uuid primary key, active boolean);
create table public.organization_memberships(organization_id uuid, user_id uuid, active boolean);
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.profiles values ('00000000-0000-0000-0000-000000000001','owner','active',null,'free'),('00000000-0000-0000-0000-000000000002','user','active',null,'free');
SQL
M="$(dirname "$0")/../supabase/migrations/20261030120000_p0_commercial_discounts.sql"
$P -f "$M"; $P -f "$M"
O=00000000-0000-0000-0000-000000000001; U=00000000-0000-0000-0000-000000000002; G=11111111-1111-1111-1111-111111111111
$P -c "select public.p0_discount_grant_create('$O','$G','user','$U',null,'starter',20,'cpn_test',now(),now()+interval '1 day',1)" >/dev/null
for i in 1 2 3 4; do $P -c "select public.p0_discount_reserve_checkout('$U','$G',gen_random_uuid(),'starter')" >/dev/null 2>&1 & done; wait
[[ "$($P -c "select count(*) from p0_discount_checkout_reservations")" == 1 ]] || { echo "FAIL: cap exceeded"; exit 1; }
R=$($P -c "select id from p0_discount_checkout_reservations")
$P -c "select public.p0_discount_capture_checkout('$R','$U','cs_test_abcdefgh12')" >/dev/null
$P -c "select public.p0_discount_capture_checkout('$R','$U','cs_test_abcdefgh12')" >/dev/null
! $P -c "select public.p0_discount_capture_checkout('$R','$U','cs_test_zzzzzzzz99')" >/dev/null 2>&1 || { echo "FAIL: double capture"; exit 1; }
[[ "$($P -c "select redemptions from p0_discount_grants")" == 1 ]] || { echo "FAIL: redemptions"; exit 1; }
[[ "$($P -c "select has_table_privilege('authenticated','public.p0_discount_grants','select')")" == f ]] || { echo "FAIL: RLS/grants"; exit 1; }
psql -qc "drop database $db"; echo "PASS p0 commercial discounts"
