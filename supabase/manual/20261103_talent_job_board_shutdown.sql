-- Garciloga Talent: remove self-service job board while retaining invited, private processes.
-- Apply ONLY after the actual Talent 1.2 production/QA schema has been verified and backed up.
-- No DROP TABLE / DELETE; existing applications and consent history remain intact.
begin;
do $$
begin
 if to_regclass('public.talent_applications') is null
    or to_regclass('public.talent_candidate_vacancies') is null
    or to_regprocedure('public.talent_candidate_apply_v1(uuid,uuid,uuid)') is null
    or to_regprocedure('talent12_private.projection_visible(uuid,uuid)') is null then
   raise exception 'TALENT_PREFLIGHT: expected integration-12 schema is missing';
 end if;
end $$;

-- REST clients cannot create an uninvited application using the legacy RPC.
revoke all on function public.talent_candidate_apply_v1(uuid,uuid,uuid) from public, anon, authenticated;

-- Remove the old public-open-vacancy candidate insert grant through RLS. Staff
-- remain governed by existing tenant/CRM grants; private invitation acceptance
-- is handled by the separate, audited server-side consent/identity RPC.
drop policy if exists portal_application_insert on public.talent_applications;
create policy portal_application_insert on public.talent_applications
 for insert to authenticated with check (false);
-- Explicitly RESTRICT all other permissive INSERT policies for logged-in non-staff
-- actors. Invited acceptance uses a separate server-only service_role RPC.
drop policy if exists talent_employer_only_application_insert on public.talent_applications;
create policy talent_employer_only_application_insert on public.talent_applications
 as restrictive for insert to authenticated
 with check (talent_private.has_role(organization_id,array['owner','recruiter']));


-- Do not expose all published job projections to any candidate just because they
-- own a Talent profile. Show only positions for their EXISTING private processes.
drop policy if exists portal_vacancies_read on public.talent_candidate_vacancies;
create policy portal_vacancies_read on public.talent_candidate_vacancies for select to authenticated
 using (
   talent_private.has_role(organization_id,array['owner','recruiter'])
   or (
     published
     and talent12_private.projection_visible(organization_id,vacancy_id)
     and exists (
       select 1 from public.talent_applications a
       where a.organization_id=talent_candidate_vacancies.organization_id
         and a.vacancy_id=talent_candidate_vacancies.vacancy_id
         and talent_private.portal_owns(a.organization_id,a.candidate_id)
     )
   )
 );
commit;

-- Verification in separate session:
-- SELECT has_function_privilege('authenticated','public.talent_candidate_apply_v1(uuid,uuid,uuid)','EXECUTE'); -- false
-- Check that an invited candidate can read only their own process projection,
-- but cannot list unrelated published vacancies or INSERT a direct application.
