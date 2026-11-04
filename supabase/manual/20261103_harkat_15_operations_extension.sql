-- Harkat · Headhunting 15. Private owner-only operational extensions.
-- Additive, versioned, no public candidate application or automated hiring decisions.
begin;
create table if not exists public.talent_employer_case_brief_revisions (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id),
 revision integer not null check (revision between 1 and 100000),
 budget_min_cents bigint check (budget_min_cents is null or budget_min_cents between 0 and 100000000000),
 budget_max_cents bigint check (budget_max_cents is null or budget_max_cents between 0 and 100000000000),
 currency text not null check (currency in ('MXN','USD')),
 work_mode text not null check (work_mode in ('onsite','hybrid','remote','unspecified')),
 seniority text not null check (seniority in ('junior','mid','senior','lead','unspecified')),
 location_text text not null default '' check (length(location_text)<=180),
 urgency text not null check (urgency in ('urgent','thirty_days','sixty_days','flexible')),
 decision_maker_role text not null default '' check (length(decision_maker_role)<=180),
 must_have text[] not null default '{}',
 nice_to_have text[] not null default '{}',
 interview_windows text not null default '' check(length(interview_windows)<=1200),
 questions_and_notes text not null check (length(questions_and_notes) between 20 and 5000),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 constraint talent_brief_budget_order check(budget_min_cents is null or budget_max_cents is null or budget_max_cents>=budget_min_cents),
 constraint talent_brief_skills_size check(cardinality(must_have)<=20 and cardinality(nice_to_have)<=20),
 unique (request_id,revision)
);
create index if not exists talent_employer_case_brief_revisions_latest on public.talent_employer_case_brief_revisions(request_id,revision desc);

create unique index if not exists talent_employer_case_sessions_request_id_id_idx
 on public.talent_employer_case_sessions(request_id,id);
create table if not exists public.talent_employer_session_scorecards (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 session_id uuid not null,
 version integer not null check (version between 1 and 100000),
 criteria jsonb not null check(jsonb_typeof(criteria)='array' and jsonb_array_length(criteria) between 1 and 12),
 synthesis text not null check(length(synthesis) between 20 and 3000),
 limitations text not null check(length(limitations) between 10 and 2000),
 reviewed_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(request_id,session_id) references public.talent_employer_case_sessions(request_id,id),
 unique(session_id,version)
);
create index if not exists talent_employer_session_scorecards_case on public.talent_employer_session_scorecards(request_id,created_at desc);

create or replace function public.talent_employer_validate_scorecard()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare item jsonb;
begin
 for item in select value from jsonb_array_elements(new.criteria) loop
  if jsonb_typeof(item)<>'object'
   or length(trim(coalesce(item->>'name',''))) not between 3 and 160
   or (coalesce(item->>'rating','')) !~ '^[1-5]$'
   or length(trim(coalesce(item->>'evidence',''))) not between 10 and 1200 then
    raise exception 'TALENT_SCORECARD_CRITERIA_INVALID' using errcode='23514';
  end if;
 end loop;
 return new;
end;
$$;
drop trigger if exists talent_employer_validate_scorecard_trg on public.talent_employer_session_scorecards;
create trigger talent_employer_validate_scorecard_trg before insert on public.talent_employer_session_scorecards
 for each row execute function public.talent_employer_validate_scorecard();

create unique index if not exists talent_employer_hires_request_id_id_idx
 on public.talent_employer_hires(request_id,id);
create table if not exists public.talent_employer_posthire_reviews (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 hire_id uuid not null,
 checkpoint smallint not null check(checkpoint in (30,60,90)),
 revision integer not null check(revision between 1 and 100000),
 observed_on date not null,
 outcome text not null check(outcome in ('on_track','attention','exited','unknown')),
 observations text not null check(length(observations) between 20 and 3000),
 next_action text not null default '' check(length(next_action)<=500),
 reviewed_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(request_id,hire_id) references public.talent_employer_hires(request_id,id),
 unique(hire_id,checkpoint,revision)
);
create index if not exists talent_employer_posthire_reviews_case on public.talent_employer_posthire_reviews(request_id,hire_id,checkpoint,revision desc);

alter table public.talent_employer_case_activities
 add column if not exists minutes_spent integer not null default 0;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.talent_employer_case_activities'::regclass and conname='talent_employer_activity_minutes_range') then
  alter table public.talent_employer_case_activities
   add constraint talent_employer_activity_minutes_range check(minutes_spent between 0 and 1440);
 end if;
end $$;
alter table public.talent_employer_offers add column if not exists decline_reason text;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.talent_employer_offers'::regclass and conname='talent_employer_offer_decline_reason_range') then
  alter table public.talent_employer_offers
   add constraint talent_employer_offer_decline_reason_range check(decline_reason is null or length(decline_reason) between 8 and 2000);
 end if;
end $$;

-- Publishing a curated shortlist in stages is allowed; 5 is a strict maximum.
-- A case-scoped transaction advisory lock serializes concurrent publications.
create or replace function public.talent_employer_shortlist_max_five()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare published_count integer;
begin
 if old.published_at is null and new.published_at is not null then
  perform pg_advisory_xact_lock(hashtextextended(new.request_id::text,732818));
  select count(*) into published_count from public.talent_employer_candidate_links
   where request_id=new.request_id and id<>new.id
    and consent_status='accepted' and published_at is not null;
  if published_count >=5 then
   raise exception 'TALENT_SHORTLIST_MAX_FIVE' using errcode='23514';
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists talent_employer_shortlist_max_five_trg on public.talent_employer_candidate_links;
create trigger talent_employer_shortlist_max_five_trg before update of published_at
 on public.talent_employer_candidate_links for each row execute function public.talent_employer_shortlist_max_five();

alter table public.talent_employer_case_brief_revisions enable row level security;
alter table public.talent_employer_session_scorecards enable row level security;
alter table public.talent_employer_posthire_reviews enable row level security;
revoke all on public.talent_employer_case_brief_revisions,public.talent_employer_session_scorecards,public.talent_employer_posthire_reviews from public,anon,authenticated,service_role;
grant select,insert on public.talent_employer_case_brief_revisions,public.talent_employer_session_scorecards,public.talent_employer_posthire_reviews to service_role;
revoke all on function public.talent_employer_validate_scorecard() from public,anon,authenticated;
revoke all on function public.talent_employer_shortlist_max_five() from public,anon,authenticated;
grant execute on function public.talent_employer_validate_scorecard() to service_role;
grant execute on function public.talent_employer_shortlist_max_five() to service_role;
commit;
