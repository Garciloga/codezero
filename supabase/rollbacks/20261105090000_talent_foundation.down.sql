-- Rollback for 20261105090000_talent_foundation. Destroys ALL talent data: QA only, or
-- production only after a verified backup and owner sign-off.
begin;
drop trigger if exists talent_membership_sync on public.organization_memberships;
drop function if exists public.talent_move_application_v1(uuid, integer, text, uuid);
drop view if exists public.talent_consent_state;
drop table if exists public.talent_billing_events, public.talent_subscriptions, public.talent_outcomes,
  public.talent_warranties, public.talent_placements, public.talent_offers, public.talent_shortlist_items,
  public.talent_shortlists, public.talent_evidence, public.talent_assessments, public.talent_interviews,
  public.talent_pipeline_events, public.talent_applications, public.talent_consents, public.talent_vacancy_members,
  public.talent_vacancies, public.talent_clients, public.talent_feature_flags cascade;
drop schema if exists talent_private cascade;
drop table if exists public.talent_candidates cascade;
commit;
