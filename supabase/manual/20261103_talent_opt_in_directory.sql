-- Garciloga Talent: company-first, explicit first-party opt-in directory.
-- Service-only private records. No public job board. No copied Academy grades.
begin;
do $$
begin
 if to_regclass('public.talent_network_candidates') is null
 or to_regclass('public.talent_network_sources') is null
 or to_regclass('public.talent_vacancies') is null
 or to_regclass('public.talent_clients') is null
 or to_regprocedure('public.talent12_network_invite(uuid,uuid,uuid,uuid,uuid,text)') is null
 then raise exception 'TALENT_DIRECTORY_PREFLIGHT: Talent integration 1.2 missing'; end if;
end $$;

alter table public.talent_network_sources drop constraint if exists talent_network_sources_kind_check;
alter table public.talent_network_sources add constraint talent_network_sources_kind_check
check(kind in ('application','referral','event','alumni','partner','authorized_list','manual_human','rediscovery','self_opt_in'));

create table if not exists public.talent_directory_profiles (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 network_id uuid not null references public.talent_network_candidates(id) on delete restrict,
 program_key text not null check (length(program_key) between 3 and 100),
 professional_name text not null check (length(professional_name) between 2 and 120),
 skills text[] not null default '{}'::text[] check (cardinality(skills) between 1 and 20),
 experience_level text not null check (experience_level in ('junior','mid','senior','unspecified')),
 discoverable boolean not null default false,
 consent_version text not null check(length(consent_version) between 5 and 100),
 consent_at timestamptz,
 consent_expires_at timestamptz,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,program_key),
 check (not discoverable or (consent_at is not null and consent_expires_at is not null and revoked_at is null))
);
create index if not exists talent_directory_live_idx on public.talent_directory_profiles
(program_key,consent_expires_at) where discoverable;
create index if not exists talent_directory_network_idx on public.talent_directory_profiles(network_id);

create table if not exists public.talent_directory_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 client_id uuid not null,
 vacancy_id uuid not null,
 profile_id uuid not null references public.talent_directory_profiles(id),
 network_id uuid not null references public.talent_network_candidates(id),
 program_key text not null,
 service text not null check(service in ('evaluation','presentation','both')),
 requested_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 cancelled_at timestamptz,
 unique(organization_id,vacancy_id,profile_id),
 foreign key (organization_id,client_id) references public.talent_clients(organization_id,id),
 foreign key (organization_id,vacancy_id) references public.talent_vacancies(organization_id,id)
);
create index if not exists talent_directory_requests_network_idx on public.talent_directory_requests(network_id,created_at desc);
create index if not exists talent_directory_requests_org_idx on public.talent_directory_requests(organization_id,created_at desc);
create table if not exists public.talent_directory_consent_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 profile_id uuid not null references public.talent_directory_profiles(id),
 action text not null check (action in ('join','renew','revoke')),
 policy_version text not null,
 recorded_at timestamptz not null default now()
);
create index if not exists talent_directory_consent_user_idx on public.talent_directory_consent_events(user_id,recorded_at desc);

-- No client (including logged-in employers or candidates) can query private records
-- through /rest/v1. All server routes must verify user identity/role before service reads.
alter table public.talent_directory_profiles enable row level security;
alter table public.talent_directory_requests enable row level security;
alter table public.talent_directory_consent_events enable row level security;
revoke all on public.talent_directory_profiles,public.talent_directory_requests,public.talent_directory_consent_events from public,anon,authenticated;
grant select,insert,update,delete on public.talent_directory_profiles,public.talent_directory_requests,public.talent_directory_consent_events to service_role;
commit;
