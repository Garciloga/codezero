-- GRC draft: audit-only progress candidates; never writes production progress.
begin;
create table grc_draft.progress_candidates (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 submission_id uuid not null,
 review_id uuid not null unique,
 learner_id uuid not null references auth.users(id),
 level integer not null check(level between 1 and 15),
 created_at timestamptz not null default now(),
 unique(tenant_id,submission_id),
 foreign key(tenant_id,submission_id) references grc_draft.submissions(tenant_id,id),
 foreign key(review_id) references grc_draft.reviews(id)
);
create or replace function grc_draft.check_progress_candidate() returns trigger
language plpgsql set search_path = '' as $grc$
declare valid_row boolean;
begin
 select true into valid_row
 from grc_draft.submissions s
 join grc_draft.assignments a on a.id=s.assignment_id and a.tenant_id=s.tenant_id
 join grc_draft.reviews r on r.id=new.review_id and r.submission_id=s.id and r.tenant_id=s.tenant_id
 join grc_draft.memberships m on m.tenant_id=s.tenant_id and m.user_id=r.reviewer_id
 where s.id=new.submission_id and s.tenant_id=new.tenant_id
 and s.learner_id=new.learner_id and a.level=new.level
 and r.decision='approved' and r.reviewer_id<>s.learner_id
 and m.active and m.role in ('owner','admin','instructor','reviewer');
 if coalesce(valid_row,false) is not true then raise exception 'invalid_grc_progress_candidate'; end if;
 return new;
end $grc$;
create trigger grc_draft_check_progress_candidate before insert on grc_draft.progress_candidates
for each row execute function grc_draft.check_progress_candidate();
alter table grc_draft.progress_candidates enable row level security;
revoke all on grc_draft.progress_candidates from public,anon,authenticated;
commit;
