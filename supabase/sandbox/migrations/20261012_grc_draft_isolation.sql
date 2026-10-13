-- GRC sandbox only. NOT a production migration. Requires Supabase auth.uid().
-- Deliberately no progress writes, no grading RPC, and no public API grants.
begin;
create schema if not exists grc_draft;
create table if not exists grc_draft.memberships (
 tenant_id uuid not null, user_id uuid not null references auth.users(id),
 role text not null check(role in ('owner','admin','manager','instructor','reviewer','learner')),
 active boolean not null default true,
 primary key(tenant_id,user_id)
);
create table if not exists grc_draft.assignments (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null, learner_id uuid not null references auth.users(id),
 level integer not null check(level between 1 and 15),
 assigned_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(tenant_id,learner_id,level)
);
create table if not exists grc_draft.submissions (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null, assignment_id uuid not null references grc_draft.assignments(id),
 learner_id uuid not null references auth.users(id),
 evidence_manifest jsonb not null default '[]'::jsonb,
 submitted_at timestamptz not null default now(),
 unique(tenant_id,id)
);
create table if not exists grc_draft.reviews (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null, submission_id uuid not null,
 reviewer_id uuid not null references auth.users(id),
 rubric jsonb not null,
 critical_errors jsonb not null default '[]'::jsonb,
 decision text not null check(decision in ('needs_revision','rejected','approved')),
 reviewed_at timestamptz not null default now(),
 foreign key(tenant_id,submission_id) references grc_draft.submissions(tenant_id,id),
 unique(submission_id,reviewer_id)
);
-- Enforce same-tenant assignment/learner relationship, even against service-role writes.
create or replace function grc_draft.check_submission_assignment() returns trigger
language plpgsql set search_path = '' as $$
begin
 if not exists(select 1 from grc_draft.assignments a where a.id=new.assignment_id and a.tenant_id=new.tenant_id and a.learner_id=new.learner_id)
 then raise exception 'assignment_mismatch'; end if;
 return new;
end $$;
drop trigger if exists grc_draft_submission_assignment on grc_draft.submissions;
create trigger grc_draft_submission_assignment before insert or update on grc_draft.submissions
for each row execute function grc_draft.check_submission_assignment();
-- Prevent reassignment of existing evidence or reviews to another tenant or person.
create or replace function grc_draft.guard_immutable_identity() returns trigger
language plpgsql set search_path = '' as $identity_guard$
begin
 if tg_table_name='submissions' and
 (new.tenant_id is distinct from old.tenant_id or new.assignment_id is distinct from old.assignment_id or new.learner_id is distinct from old.learner_id)
 then raise exception 'submission_identity_immutable'; end if;
 if tg_table_name='reviews' and
 (new.tenant_id is distinct from old.tenant_id or new.submission_id is distinct from old.submission_id or new.reviewer_id is distinct from old.reviewer_id)
 then raise exception 'review_identity_immutable'; end if;
 return new;
end $identity_guard$;
create trigger grc_draft_submission_immutable before update on grc_draft.submissions
for each row execute function grc_draft.guard_immutable_identity();
create trigger grc_draft_review_immutable before update on grc_draft.reviews
for each row execute function grc_draft.guard_immutable_identity();
create or replace function grc_draft.check_review_identity() returns trigger
language plpgsql set search_path = '' as $$
declare learner uuid;
begin
 select s.learner_id into learner from grc_draft.submissions s where s.id=new.submission_id and s.tenant_id=new.tenant_id;
 if learner is null or learner=new.reviewer_id then raise exception 'independent_review_required'; end if;
 if not exists(select 1 from grc_draft.memberships m where m.tenant_id=new.tenant_id and m.user_id=new.reviewer_id and m.active and m.role in ('reviewer','instructor','admin','owner'))
 then raise exception 'reviewer_not_authorized'; end if;
 return new;
end $$;
drop trigger if exists grc_draft_review_identity on grc_draft.reviews;
create trigger grc_draft_review_identity before insert or update on grc_draft.reviews
for each row execute function grc_draft.check_review_identity();
alter table grc_draft.memberships enable row level security;
alter table grc_draft.assignments enable row level security;
alter table grc_draft.submissions enable row level security;
alter table grc_draft.reviews enable row level security;
-- No direct access granted to anon/authenticated: server-side endpoints and
-- explicit reviewed RPCs must be built and audited before any rollout.
revoke all on schema grc_draft from public,anon,authenticated;
revoke all on all tables in schema grc_draft from public,anon,authenticated;
revoke all on all functions in schema grc_draft from public,anon,authenticated;
alter default privileges in schema grc_draft revoke all on tables from public,anon,authenticated;
alter default privileges in schema grc_draft revoke execute on functions from public,anon,authenticated;
commit;
