-- MentorMatch follow-through: optional, mutually accepted sessions, private to pair participants.
-- New migration: apply first in QA, keep CODEZERO_GROWTH_ADVANCED disabled in production.
create table if not exists public.suite_mentoring_sessions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 pair_id uuid not null references public.mentoring_pairs(id) on delete cascade,
 created_by uuid not null references public.profiles(id),
 scheduled_at timestamptz not null,
 agenda text not null check(char_length(agenda) between 10 and 1800),
 state text not null default 'proposed'
   check(state in ('proposed','accepted','completed','cancelled')),
 summary text not null default '' check(char_length(summary)<=2500),
 revision integer not null default 1 check(revision between 1 and 1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists suite_mentoring_sessions_pair_date
 on public.suite_mentoring_sessions(organization_id,pair_id,scheduled_at desc);
alter table public.suite_mentoring_sessions enable row level security;
create policy "Mentoring session participants, both active in same organization"
 on public.suite_mentoring_sessions for select to authenticated using (
 exists (
  select 1 from public.mentoring_pairs p
   join public.organization_memberships mine
    on mine.organization_id=p.organization_id and mine.user_id=(select auth.uid()) and mine.active
   join public.organization_memberships other_member
    on other_member.organization_id=p.organization_id and
     other_member.user_id=(case when p.mentor_id=(select auth.uid()) then p.mentee_id else p.mentor_id end)
     and other_member.active
  where p.id=suite_mentoring_sessions.pair_id and
    p.organization_id=suite_mentoring_sessions.organization_id
    and (p.mentor_id=(select auth.uid()) or p.mentee_id=(select auth.uid()))
    and p.mentor_accepted_at is not null and p.mentee_accepted_at is not null
    and p.ended_at is null
 )
);
-- Server API performs controlled transitions with membership and revision checks.
revoke all privileges on table public.suite_mentoring_sessions from public,anon,authenticated;
grant select on table public.suite_mentoring_sessions to authenticated;
