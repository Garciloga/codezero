-- Candidate only: exercised in disposable PostgreSQL (PGlite), NOT a production migration.
-- B3 · learner feedback on adaptive recommendations (dismiss / postpone / restore).
-- Append-only: each row is an audited event; the current state of a pair is its latest row.
-- A row never assigns, grades or changes competency evidence.
create table public.learning_recommendation_feedback (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 organization_id uuid references public.organizations(id) on delete cascade,
 request_id uuid not null,
 recommendation_id text not null check(recommendation_id ~ '^rec_[0-9a-z]{1,13}$'),
 activity_key text not null check(activity_key ~ '^[a-z0-9:_-]{3,140}$'),
 competency text not null check(competency in ('communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration')),
 action text not null check(action in ('dismissed','postponed','restored')),
 until timestamptz,
 created_at timestamptz not null default now(),
 check((action='postponed')=(until is not null)),
 -- Identical retries are absorbed by this key; the client keeps the same request_id.
 unique(user_id,request_id)
);
create index learning_recommendation_feedback_lookup on public.learning_recommendation_feedback(user_id,organization_id,activity_key,competency,created_at desc,id desc);
alter table public.learning_recommendation_feedback enable row level security;
revoke all on public.learning_recommendation_feedback from public,anon,authenticated;
grant select,insert on public.learning_recommendation_feedback to authenticated;
grant select on public.learning_recommendation_feedback to service_role;
-- Only the person's own rows; organization rows only while an active member of that organization.
create policy learning_recommendation_feedback_select on public.learning_recommendation_feedback for select to authenticated
 using (user_id=(select auth.uid()) and (organization_id is null or exists(select 1 from public.organization_memberships m where m.organization_id=learning_recommendation_feedback.organization_id and m.user_id=(select auth.uid()) and m.active)));
create policy learning_recommendation_feedback_insert on public.learning_recommendation_feedback for insert to authenticated
 with check (user_id=(select auth.uid())
  and (organization_id is null or exists(select 1 from public.organization_memberships m where m.organization_id=learning_recommendation_feedback.organization_id and m.user_id=(select auth.uid()) and m.active))
  and (until is null or (until>now() and until<=now()+interval '90 days'))
  and created_at between now()-interval '1 minute' and now()+interval '1 minute');
-- No UPDATE/DELETE grants or policies: history is never rewritten. Account deletion cascades.
-- Rollback: drop table public.learning_recommendation_feedback; (no other object depends on it).
