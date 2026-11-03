-- TALENT-03 · Sourcing, Talent Network y alianzas.
-- Contacto solo como hash con pimienta; consentimientos con caducidad; suppression list; auditoría append-only.
-- Acceso exclusivo vía service_role desde rutas de staff (/api/admin/talent/sourcing).
create table if not exists public.talent_network_sources(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in('application','referral','event','alumni','partner','authorized_list','manual_human','rediscovery')),
 name text not null check(char_length(name) between 2 and 160),
 origin text not null check(origin !~* '(scrap|crawler|purchased|bought|harvest|auto_extract)'),
 legal_basis text not null check(legal_basis in('consent','pre_contract','legitimate_interest_reviewed')),
 evidence text not null check(char_length(evidence) between 8 and 500),
 owner uuid not null references public.profiles(id),
 approved boolean not null default false,
 approved_by uuid references public.profiles(id),
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create table if not exists public.talent_network_partners(
 id uuid primary key default gen_random_uuid(),
 name text not null,
 scopes text[] not null default '{}',
 allowed_skills text[] not null default '{}',
 active boolean not null default true,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create table if not exists public.talent_network_candidates(
 id uuid primary key default gen_random_uuid(),
 display_name text not null,
 email_hash text,
 phone_hash text,
 skills text[] not null default '{}',
 source text not null,
 source_id uuid references public.talent_network_sources(id) on delete restrict,
 partner_id uuid references public.talent_network_partners(id) on delete set null,
 consents jsonb not null default '[]'::jsonb,
 status text not null default 'prospect' check(status in('prospect','invited','candidate','suppressed')),
 passive boolean not null default true,
 alumni boolean not null default false,
 invitation_token_hash text,
 invitation_expires_at timestamptz,
 last_activity_at timestamptz,
 created_at timestamptz not null default now(),
 check(email_hash is not null or phone_hash is not null)
);
create unique index if not exists talent_network_candidates_email_uq on public.talent_network_candidates(email_hash) where email_hash is not null;
create unique index if not exists talent_network_candidates_phone_uq on public.talent_network_candidates(phone_hash) where phone_hash is not null;
create index if not exists talent_network_candidates_skills_idx on public.talent_network_candidates using gin(skills);
create table if not exists public.talent_network_suppression(
 contact_hash text primary key,
 reason text not null default 'withdrawn',
 created_at timestamptz not null default now()
);
create table if not exists public.talent_network_outreach_tasks(
 id uuid primary key default gen_random_uuid(),
 candidate_id uuid not null references public.talent_network_candidates(id) on delete cascade,
 owner uuid not null references public.profiles(id),
 channel text not null check(channel in('email','phone','event','referral_intro')),
 note text not null default '' check(char_length(note)<=1000),
 due_at timestamptz not null,
 status text not null default 'pending' check(status in('pending','done','cancelled')),
 created_at timestamptz not null default now()
);
create index if not exists talent_network_outreach_due_idx on public.talent_network_outreach_tasks(due_at) where status='pending';
create table if not exists public.talent_network_audit_events(
 id bigint generated always as identity primary key,
 at timestamptz not null default now(),
 actor text not null,
 action text not null,
 subject text not null,
 detail jsonb not null default '{}'::jsonb,
 prev text not null,
 hash text not null unique
);
create or replace function public.talent_network_audit_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'TALENT_AUDIT_APPEND_ONLY'; end $$;
drop trigger if exists talent_network_audit_no_change on public.talent_network_audit_events;
create trigger talent_network_audit_no_change before update or delete on public.talent_network_audit_events for each row execute function public.talent_network_audit_immutable();
do $$ declare t text; begin
 foreach t in array array['talent_network_sources','talent_network_partners','talent_network_candidates','talent_network_suppression','talent_network_outreach_tasks','talent_network_audit_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on table public.%I to service_role',t);
 end loop; end $$;
grant delete on table public.talent_network_outreach_tasks to service_role;
