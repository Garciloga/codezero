-- GRC advanced DRAFT isolated ledger. Never apply to production.
-- Requires 20261012_grc_draft_isolation.sql executed in disposable DB first.
-- This is SECURITY INVOKER. Only trusted server-side reviewer workflows may call it.
begin;
-- Private, independently verified practices are required before credit.
create table if not exists grc_draft.verified_practices (
 tenant_id uuid not null,
 submission_id uuid not null,
 practice_id text not null check(length(practice_id) between 1 and 100),
 evidence_reference text not null check(length(evidence_reference) between 1 and 200),
 reviewer_id uuid not null references auth.users(id),
 verified_at timestamptz not null default now(),
 primary key(tenant_id,submission_id,practice_id),
 foreign key(tenant_id,submission_id) references grc_draft.submissions(tenant_id,id)
);
alter table grc_draft.verified_practices enable row level security;
revoke all on grc_draft.verified_practices from public,anon,authenticated;

create table if not exists grc_draft.level_progress (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 learner_id uuid not null references auth.users(id),
 level integer not null check(level between 1 and 15),
 review_id uuid not null unique references grc_draft.reviews(id),
 submission_id uuid not null,
 score100 integer not null check(score100 between 80 and 100),
 recorded_at timestamptz not null default now(),
 unique(tenant_id,learner_id,level),
 foreign key(tenant_id,submission_id) references grc_draft.submissions(tenant_id,id)
);
alter table grc_draft.level_progress enable row level security;
revoke all on grc_draft.level_progress from public, anon, authenticated;
create or replace function grc_draft.record_verified_progress(p_review_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $grc_progress$
declare
 reviewed record;
 scores jsonb;
 score_count int;
 score_sum int;
 valid_count int;
 evidence_count int;
 evidence_unique int;
 expected_minimum int;
 recorded_review uuid;
begin
 if p_review_id is null then raise exception 'review_id_required'; end if;
 select r.id, r.tenant_id, r.reviewer_id, r.decision, r.rubric, r.critical_errors,
        s.id as submission_id, s.learner_id, s.evidence_manifest,
        a.level, a.tenant_id as assignment_tenant, a.learner_id as assignment_learner
 into reviewed
 from grc_draft.reviews r
 join grc_draft.submissions s on (s.id=r.submission_id and s.tenant_id=r.tenant_id)
 join grc_draft.assignments a on (a.id=s.assignment_id and a.tenant_id=s.tenant_id and a.learner_id=s.learner_id)
 where r.id=p_review_id
 for update of r;
 if not found then raise exception 'verified_review_not_found'; end if;
 if reviewed.decision <> 'approved' then raise exception 'approved_review_required'; end if;
 if reviewed.reviewer_id=reviewed.learner_id then raise exception 'independent_reviewer_required'; end if;
 if not exists(
  select 1 from grc_draft.memberships m
  where m.user_id=reviewed.reviewer_id and m.tenant_id=reviewed.tenant_id
    and m.active and m.role in ('owner','admin','instructor','reviewer')
 ) then raise exception 'active_independent_reviewer_required'; end if;
 if reviewed.rubric->>'humanReviewed' is distinct from 'true'
    or jsonb_typeof(reviewed.rubric->'competencyScores') <> 'object'
 then raise exception 'server_approved_rubric_required'; end if;
 if jsonb_typeof(reviewed.critical_errors)<>'array'
    or jsonb_array_length(reviewed.critical_errors)<>0
 then raise exception 'critical_errors_block_progress'; end if;
 if jsonb_typeof(reviewed.evidence_manifest)<>'array'
 then raise exception 'five_verified_evidences_required'; end if;
 select count(*),count(distinct v.value)
 into evidence_count,evidence_unique
 from jsonb_array_elements_text(reviewed.evidence_manifest) v;
 if evidence_count<5 or evidence_unique<5
 then raise exception 'five_distinct_evidences_required'; end if;
 scores:=reviewed.rubric->'competencyScores';
 select count(*),
        count(*) filter(where jsonb_typeof(x.value)='number' and x.value::text ~ '^[0-4]$'),
        coalesce(sum(case when jsonb_typeof(x.value)='number' and x.value::text ~ '^[0-4]$'
              then (x.value::text)::int else 0 end),0)
 into score_count,valid_count,score_sum
 from jsonb_each(scores) x;
 if score_count<>5 or valid_count<>5 then raise exception 'five_integer_scores_required'; end if;
 if exists(select 1 from jsonb_each(scores) x where (x.value::text)::int<3)
 then raise exception 'competency_below_minimum'; end if;
 expected_minimum:=case when reviewed.level>=8 then 90 when reviewed.level>=4 then 85 else 80 end;
 if score_sum*5<expected_minimum then raise exception 'score_below_level_threshold'; end if;
 if (select count(distinct v.practice_id) from grc_draft.verified_practices v
      join grc_draft.memberships m on (m.tenant_id=v.tenant_id and m.user_id=v.reviewer_id)
     where v.tenant_id=reviewed.tenant_id and v.submission_id=reviewed.submission_id
       and v.reviewer_id<>reviewed.learner_id
       and m.active and m.role in ('owner','admin','instructor','reviewer')) < 5
 then raise exception 'five_independently_verified_practices_required'; end if;
 insert into grc_draft.level_progress(tenant_id,learner_id,level,review_id,submission_id,score100)
 values(reviewed.tenant_id,reviewed.learner_id,reviewed.level,reviewed.id,reviewed.submission_id,score_sum*5)
 on conflict do nothing;
 select p.review_id into recorded_review
 from grc_draft.level_progress p
 where p.tenant_id=reviewed.tenant_id and p.learner_id=reviewed.learner_id and p.level=reviewed.level;
 if recorded_review is distinct from reviewed.id then raise exception 'conflicting_progress_review'; end if;
 return true;
end;
$grc_progress$;
revoke all on function grc_draft.record_verified_progress(uuid) from public,anon,authenticated;
-- In a completed ledger, never edit verified practice or evidentiary basis.
create or replace function grc_draft.reject_recorded_evidence_mutation()
returns trigger language plpgsql set search_path = '' as $evidence_lock$
declare checked_submission uuid;
begin
 checked_submission:=case when tg_op='DELETE' then old.submission_id else new.submission_id end;
 if exists(select 1 from grc_draft.level_progress p where p.submission_id=checked_submission)
 then raise exception 'credited_evidence_immutable'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end;
$evidence_lock$;
drop trigger if exists grc_draft_practice_evidence_lock on grc_draft.verified_practices;
create trigger grc_draft_practice_evidence_lock before update or delete on grc_draft.verified_practices
for each row execute function grc_draft.reject_recorded_evidence_mutation();

create or replace function grc_draft.reject_recorded_submission_mutation()
returns trigger language plpgsql set search_path = '' as $submission_lock$
begin
 if exists(select 1 from grc_draft.level_progress p where p.submission_id=old.id)
    and new.evidence_manifest is distinct from old.evidence_manifest
 then raise exception 'credited_submission_immutable'; end if;
 return new;
end;
$submission_lock$;
drop trigger if exists grc_draft_submission_evidence_lock on grc_draft.submissions;
create trigger grc_draft_submission_evidence_lock before update on grc_draft.submissions
for each row execute function grc_draft.reject_recorded_submission_mutation();

revoke all on function grc_draft.reject_recorded_evidence_mutation() from public,anon,authenticated;
revoke all on function grc_draft.reject_recorded_submission_mutation() from public,anon,authenticated;

-- Historic evidence is immutable: a later update must not silently rewrite its basis.
create or replace function grc_draft.reject_recorded_review_mutation()
returns trigger language plpgsql set search_path = '' as $review_lock$
begin
 if exists(select 1 from grc_draft.level_progress p where p.review_id=old.id)
    and (new.decision is distinct from old.decision
      or new.rubric is distinct from old.rubric
      or new.critical_errors is distinct from old.critical_errors)
 then raise exception 'recorded_review_immutable'; end if;
 return new;
end;
$review_lock$;
drop trigger if exists grc_draft_review_recorded_lock on grc_draft.reviews;
create trigger grc_draft_review_recorded_lock before update on grc_draft.reviews
for each row execute function grc_draft.reject_recorded_review_mutation();

create or replace function grc_draft.reject_progress_mutation()
returns trigger language plpgsql set search_path = '' as $progress_lock$
begin
 raise exception 'grc_progress_append_only';
end;
$progress_lock$;
drop trigger if exists grc_draft_progress_locked on grc_draft.level_progress;
create trigger grc_draft_progress_locked before update or delete on grc_draft.level_progress
for each row execute function grc_draft.reject_progress_mutation();

revoke all on function grc_draft.reject_recorded_review_mutation() from public,anon,authenticated;
revoke all on function grc_draft.reject_progress_mutation() from public,anon,authenticated;
commit;
