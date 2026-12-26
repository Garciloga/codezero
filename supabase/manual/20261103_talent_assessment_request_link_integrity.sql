-- QA-first guard: a human recommendation cannot cross employer cases by pairing a request with a link from another request.
-- Run after 20261103_talent_employer_assessment_recommendations.sql.
begin;
create unique index if not exists talent_employer_candidate_links_request_id_id_idx
  on public.talent_employer_candidate_links(request_id,id);
do $$
begin
 if not exists (
  select 1 from pg_constraint
  where conrelid='public.talent_employer_assessment_recommendations'::regclass
    and conname='talent_assessment_recommendations_link_request_fkey'
 ) then
  alter table public.talent_employer_assessment_recommendations
   add constraint talent_assessment_recommendations_link_request_fkey
   foreign key (request_id,link_id)
   references public.talent_employer_candidate_links(request_id,id);
 end if;
end;
$$;
-- The assessment table remains RLS protected and service_role-only for INSERT / SELECT.
commit;