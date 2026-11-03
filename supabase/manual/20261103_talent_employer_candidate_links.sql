-- Talent B2B: private owner-sourced candidates and per-employer-request consent.
-- QA only until authenticated E2E is certified; never expose Talent Network identities via Data API.
begin;
create table if not exists public.talent_employer_candidate_links (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 candidate_id uuid not null references public.talent_network_candidates(id),
 invited_by uuid not null references auth.users(id),
 invite_hash text not null unique check (length(invite_hash)=64),
 invited_at timestamptz not null default now(),
 invite_expires_at timestamptz not null,
 consent_status text not null default 'invited'
   check (consent_status in ('invited','accepted','declined','revoked')),
 consent_policy_version text not null default 'talent-employer-sharing-v1',
 consented_at timestamptz,
 revoked_at timestamptz,
 published_at timestamptz,
 changed_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (request_id,candidate_id),
 constraint talent_employer_link_publish_only_accepted
   check (published_at is null or (consent_status='accepted' and revoked_at is null)),
 constraint talent_employer_link_accepted_timestamp
   check (consent_status<>'accepted' or consented_at is not null)
);
create index if not exists talent_employer_candidate_links_request
 on public.talent_employer_candidate_links(request_id,consent_status,published_at);
create index if not exists talent_employer_candidate_links_candidate
 on public.talent_employer_candidate_links(candidate_id);

create table if not exists public.talent_employer_candidate_events (
 id bigint generated always as identity primary key,
 link_id uuid not null references public.talent_employer_candidate_links(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 action text not null check(action in ('invite','accept','decline','revoke','publish','unpublish')),
 policy_version text,
 created_at timestamptz not null default now()
);
create index if not exists talent_employer_candidate_events_link
 on public.talent_employer_candidate_events(link_id,created_at desc);

alter table public.talent_employer_candidate_links enable row level security;
alter table public.talent_employer_candidate_events enable row level security;
revoke all on public.talent_employer_candidate_links from public,anon,authenticated;
revoke all on public.talent_employer_candidate_events from public,anon,authenticated;
revoke all on sequence public.talent_employer_candidate_events_id_seq from public,anon,authenticated;
grant select,insert,update on public.talent_employer_candidate_links to service_role;
grant select,insert on public.talent_employer_candidate_events to service_role;
grant usage,select on sequence public.talent_employer_candidate_events_id_seq to service_role;
commit;
