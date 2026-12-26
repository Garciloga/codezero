-- Headhunting Intelligence Suite · recomendaciones internas y versionadas, no decisiones automatizadas.
-- Requiere QA/E2E antes de aplicar en producción.
begin;
create table if not exists public.talent_employer_assessment_recommendations (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id),
 link_id uuid not null references public.talent_employer_candidate_links(id),
 reviewer_id uuid not null references auth.users(id),
 outcome text not null check(outcome in ('pending','recommend','consider','not_recommended')),
 strengths text[] not null default '{}',
 gaps text[] not null default '{}',
 rationale text not null check(length(rationale) between 25 and 5000),
 evidence_summary text not null check(length(evidence_summary) between 15 and 4000),
 created_at timestamptz not null default now(),
 check(cardinality(strengths)<=10 and cardinality(gaps)<=10)
);
create index if not exists talent_employer_assessment_recommendations_case
 on public.talent_employer_assessment_recommendations(request_id,link_id,created_at desc);
alter table public.talent_employer_assessment_recommendations enable row level security;
revoke all on public.talent_employer_assessment_recommendations from public,anon,authenticated;
grant select,insert on public.talent_employer_assessment_recommendations to service_role;
-- Solo se insertan revisiones; los cambios dejan un nuevo registro, nunca sobrescriben historial.
-- Ningún cliente puede consultar esta tabla por la Data API ni por rutas existentes.
commit;