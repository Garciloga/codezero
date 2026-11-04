-- Defense in depth: refuse recommendation INSERT when company-specific or pool consent is no longer active.
-- The API already checks consent, but the DB trigger closes the read/insert race for revocations.
begin;
create or replace function public.talent_employer_recommendation_current_consent()
returns trigger
language plpgsql security invoker set search_path=pg_catalog,public
as $$
declare
  permit record;
  profile record;
begin
 select candidate_id,consent_status,revoked_at,consented_at
  into permit
  from public.talent_employer_candidate_links
  where request_id=new.request_id and id=new.link_id
  for share;
 if not found or permit.consent_status is distinct from 'accepted'
   or permit.revoked_at is not null or permit.consented_at is null then
  raise exception 'TALENT_ASSESSMENT_CURRENT_CONSENT_REQUIRED' using errcode='23514';
 end if;
 select status,consents into profile
  from public.talent_network_candidates where id=permit.candidate_id for share;
 if not found or profile.status='suppressed' or
    not exists (
      select 1 from jsonb_array_elements(coalesce(profile.consents,'[]'::jsonb)) as consent
      where consent->>'purpose'='talent_pool'
        and consent->>'withdrawn_at' is null
        and (consent->>'granted_at')::timestamptz<=now()
        and (consent->>'expires_at')::timestamptz>now()
    ) then
  raise exception 'TALENT_ASSESSMENT_POOL_CONSENT_REQUIRED' using errcode='23514';
 end if;
 return new;
end;
$$;
drop trigger if exists talent_employer_recommendation_current_consent_trg
 on public.talent_employer_assessment_recommendations;
create trigger talent_employer_recommendation_current_consent_trg
 before insert on public.talent_employer_assessment_recommendations
 for each row execute function public.talent_employer_recommendation_current_consent();
revoke all on function public.talent_employer_recommendation_current_consent() from public,anon,authenticated;
grant execute on function public.talent_employer_recommendation_current_consent() to service_role;
commit;