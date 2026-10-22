-- Retain all stored preferences; only extend the existing mode allow-list.
-- This constraint name is grounded in both QA and production catalog inspection.
begin;
alter table public.user_preferences
  drop constraint user_preferences_mode_check;
alter table public.user_preferences
  add constraint user_preferences_mode_check
  check (mode in ('system','light','dark','schedule'));
commit;
