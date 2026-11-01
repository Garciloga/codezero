-- QA ONLY: restore missing read models from repository migrations; no production rollout.
create table public.site_daily_metrics(day date not null default current_date,page_key text not null check(page_key in ('home','pricing','registration','roadmap')),visits bigint not null default 0,primary key(day,page_key));
alter table public.site_daily_metrics enable row level security;
revoke all on public.site_daily_metrics from public,anon,authenticated;
grant all on public.site_daily_metrics to service_role;
create table public.activation_events(user_id uuid not null references public.profiles(id) on delete cascade,event text not null check(event in ('registered','first_lesson','first_submission','first_assignment','week_return')),observed_at timestamptz not null default now(),primary key(user_id,event));
alter table public.activation_events enable row level security;
revoke all on public.activation_events from public,anon,authenticated;
grant all on public.activation_events to service_role;
create table public.public_portfolios(user_id uuid primary key references public.profiles(id) on delete cascade,share_token uuid not null unique default gen_random_uuid(),published boolean not null default false,display_name text not null check(length(display_name) between 2 and 120),evidence_ids uuid[] not null default '{}',certificate_ids uuid[] not null default '{}',competency_keys text[] not null default '{}',consent_at timestamptz,updated_at timestamptz not null default now(),check(cardinality(evidence_ids)<=100 and cardinality(certificate_ids)<=100 and cardinality(competency_keys)<=10),check(not published or consent_at is not null));
alter table public.public_portfolios enable row level security;
revoke all on public.public_portfolios from public,anon,authenticated;
grant all on public.public_portfolios to service_role;
create table public.notice_read_states(user_id uuid not null references public.profiles(id) on delete cascade,event_key text not null check(length(event_key)<=240),read_at timestamptz not null default now(),primary key(user_id,event_key));
alter table public.notice_read_states enable row level security;
revoke all on public.notice_read_states from public,anon,authenticated;
grant all on public.notice_read_states to service_role;
create table public.account_cancellation_history(
 event_id text primary key references public.stripe_webhook_events(event_id),user_id uuid not null references auth.users(id),
 subscription_id text not null,action text not null check(action in ('scheduled','reversed','ended')),occurred_at timestamptz not null
);
alter table public.account_cancellation_history enable row level security;
revoke all on public.account_cancellation_history from public,anon,authenticated;
grant all on public.account_cancellation_history to service_role;
create function public.activation_cohorts(p_actor uuid) returns table(week timestamptz,registered bigint,first_lesson bigint,first_submission bigint,first_assignment bigint,week_return bigint) language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 return query select date_trunc('week',p.created_at),count(distinct e.user_id) filter(where e.event='registered'),count(distinct e.user_id) filter(where e.event='first_lesson'),count(distinct e.user_id) filter(where e.event='first_submission'),count(distinct e.user_id) filter(where e.event='first_assignment'),count(distinct e.user_id) filter(where e.event='week_return') from public.activation_events e join public.profiles p on p.id=e.user_id where e.observed_at>=now()-interval '90 days' group by 1 order by 1 desc;
end $$;
revoke all on function public.activation_cohorts(uuid) from public,anon,authenticated;
grant execute on function public.activation_cohorts(uuid) to service_role;
-- Metadata-only editorial review ledger, not linked to student progress.
-- Service-role read/write happens exclusively after server-side requireOwner.
CREATE TABLE IF NOT EXISTS public.owner_lesson_editorial_reviews (
 program_key text NOT NULL CHECK (length(program_key) BETWEEN 2 AND 80),
 lesson_key text NOT NULL CHECK (length(lesson_key) BETWEEN 2 AND 150),
 content_hash text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK (state IN ('reviewed','observation')),
 note text NULL CHECK (note IS NULL OR length(note) <= 500),
 reviewed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(program_key,lesson_key),
 CONSTRAINT observation_has_note CHECK (state <> 'observation' OR length(trim(COALESCE(note,'')))>=5)
);
CREATE INDEX IF NOT EXISTS owner_review_person_idx ON public.owner_lesson_editorial_reviews (reviewed_by,reviewed_at DESC);
ALTER TABLE public.owner_lesson_editorial_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.owner_lesson_editorial_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.owner_lesson_editorial_reviews TO service_role;

grant select on public.notice_read_states to authenticated;
create policy own_notice_states on public.notice_read_states for select to authenticated using(user_id=(select auth.uid()) and read_at>now()-interval '90 days');
notify pgrst,'reload schema';
