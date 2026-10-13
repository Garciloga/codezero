-- PROPOSAL ONLY · DO NOT APPLY, not a migration, never included in supabase/migrations.
-- Garciloga B0 LOCAL account baseline privilege hardening review, 12 October 2026.
--
-- BACKGROUND
-- 001_initial.sql historically grants table-wide UPDATE to authenticated,
-- while its own-row RLS policy only restricts ROWS, not COLUMNS.
-- A client may therefore have permission to change role, plan or billing fields.
-- Actual production permissions have NOT been inspected. This file is a proposed
-- fix for review against a freshly reconstructed, disposable LOCAL baseline.
--
-- PRECONDITIONS (ALL REQUIRED, NOT SATISFIED AUTOMATICALLY)
-- 1. Review effective grants and code paths across ALL migrations in local QA.
-- 2. Confirm the operation runs ONLY against isolated local 127.0.0.1:54323.
-- 3. Confirm no real people, payments, tokens, or linked hosted database.
-- 4. Test server-only routes for full_name, avatar, billing, onboarding.
-- 5. Test signed-in learner/manager/owner cannot change ANY profile column.
-- 6. Reviewer approves a separate local-only sandbox experiment and rollback.
--
-- SECURITY DECISION FOR REVIEW: clients READ their own profile (existing RLS),
-- but profile WRITES are performed via authenticated, authorized server routes.
-- Granting service_role below never authorizes arbitrary client writes.
--
-- BEGIN DRAFT. Never copy/paste without the prerequisites and explicit review.
begin;

revoke update on table public.profiles from PUBLIC, anon, authenticated;

-- REVOKE at table level does not necessarily remove historical COLUMN grants.
-- Remove explicit column UPDATE grants for all CURRENT profile columns.
-- The effective permission audit must still catch inherited privileges.
do $local_profile_update_lock$
declare
  v_column text;
begin
  for v_column in
    select attname::text from pg_catalog.pg_attribute
    where attrelid = 'public.profiles'::regclass
      and attnum > 0 and not attisdropped
  loop
    execute format(
      'revoke update (%I) on table public.profiles from PUBLIC, anon, authenticated',
      v_column
    );
  end loop;
end;
$local_profile_update_lock$;

-- Trusted server workflows require a permissioned server-side principal.
-- Never issue service_role credentials to the browser or mobile app.
grant select, update on table public.profiles to service_role;

commit;
-- END DRAFT.
--
-- POSTCONDITIONS FOR LOCAL REVIEW
-- Run: node scripts/garciloga-local-profile-privileges.mjs | Set-Clipboard
-- Paste the generated READ-ONLY query in Supabase Studio LOCAL ONLY.
-- Every existing profile column must report CLIENT_UPDATE_DENIED.
-- Test with actual Supabase signed-in mock users, RLS and server-only routes.
-- A passing catalog screen is NOT E2E approval or deployment authorization.
