-- Garciloga Business Intelligence & Services (Frente 2). Staged only: apply on isolated QA first.
-- Tenant isolation: every row carries organization_id; SELECT via RLS for active members with
-- an allowed role; all writes go through the validated server API (service role) after a
-- server-side capability check. No billing provider is touched (billing_status only).
create schema if not exists business_intel_private;
revoke all on schema business_intel_private from public,anon;
grant usage on schema business_intel_private to authenticated;

create or replace function business_intel_private.member_role(p_org uuid) returns text
language sql stable security definer set search_path='' as $$
 select m.role from public.organization_memberships m join public.organizations o on o.id=m.organization_id
 where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active and o.active limit 1 $$;
create or replace function business_intel_private.is_lead(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(business_intel_private.member_role(p_org) in ('owner','admin','manager','supervisor'),false) $$;
create or replace function business_intel_private.is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(business_intel_private.member_role(p_org) in ('owner','admin'),false) $$;
revoke all on function business_intel_private.member_role(uuid),business_intel_private.is_lead(uuid),business_intel_private.is_admin(uuid) from public,anon;
grant execute on function business_intel_private.member_role(uuid),business_intel_private.is_lead(uuid),business_intel_private.is_admin(uuid) to authenticated;

-- Settings: retention and export control per organization.
create table public.business_intel_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 retention_days integer not null default 730 check (retention_days between 90 and 3650),
 export_roles text[] not null default '{owner,admin}' check (export_roles <@ array['owner','admin','manager','supervisor']::text[]),
 data_mode text not null default 'real' check (data_mode in ('real','demo')),
 updated_by uuid references auth.users(id), updated_at timestamptz not null default now());

-- Audit log (append-only) and event outbox (never dispatched without integration review).
create table public.business_intel_audit_log (
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid not null references auth.users(id), correlation_id uuid not null,
 action text not null check (char_length(action) between 3 and 80),
 resource_type text not null, resource_id text, detail jsonb not null default '{}',
 created_at timestamptz not null default now());
create index on public.business_intel_audit_log(organization_id,created_at desc);
create table public.business_intel_events (
 id uuid primary key, schema_version smallint not null default 1 check (schema_version=1),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 event_type text not null check (event_type in ('quality.audit.completed','customer.health.updated','talent.match.reviewed','process.improvement.completed','voice.feedback.submitted','business.service.requested')),
 resource_type text not null, resource_id uuid not null, occurred_at timestamptz not null default now(),
 payload jsonb not null default '{}', dispatched boolean not null default false check (not dispatched));
create index on public.business_intel_events(organization_id,occurred_at desc);

-- Shared corrective / improvement / recovery actions.
create table public.business_intel_actions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 module text not null check (module in ('quality','health','process','voice','services')),
 resource_id uuid, title text not null check (char_length(title) between 3 and 160),
 detail text not null default '' check (char_length(detail)<=2000),
 owner_id uuid references auth.users(id), due_on date,
 status text not null default 'open' check (status in ('open','in_progress','done','cancelled')),
 metric text check (metric is null or metric ~ '^[a-z0-9_]{2,60}$'), baseline numeric, result numeric,
 outcome text not null default '' check (char_length(outcome)<=2000),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.business_intel_actions(organization_id,module,status);

-- F2.1 Quality
create table public.business_intel_quality_templates (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check (char_length(name) between 3 and 120), criteria jsonb not null check (jsonb_typeof(criteria)='array'),
 active boolean not null default true, version integer not null default 1,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now());
create table public.business_intel_quality_audits (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 template_id uuid not null references public.business_intel_quality_templates(id),
 subject_type text not null check (subject_type in ('ticket','conversation','service')),
 subject_ref text not null check (char_length(subject_ref) between 1 and 120),
 consent_confirmed boolean not null default false,
 agent_id uuid references auth.users(id), team text not null default '' check (char_length(team)<=80),
 scores jsonb not null check (jsonb_typeof(scores)='array'), score numeric(5,1), critical_failed text[] not null default '{}',
 evidence text not null default '' check (char_length(evidence)<=4000),
 state text not null default 'completed' check (state in ('draft','completed','appealed','reviewed')),
 appeal_reason text not null default '' check (char_length(appeal_reason)<=2000),
 review_note text not null default '' check (char_length(review_note)<=2000),
 auditor_id uuid not null references auth.users(id), audited_at timestamptz not null default now(),
 check (subject_type<>'conversation' or consent_confirmed));
create index on public.business_intel_quality_audits(organization_id,audited_at desc);

-- F2.2 Customer Health
create table public.business_intel_accounts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check (char_length(name) between 2 and 160), segment text not null default '' check (char_length(segment)<=60),
 account_manager_id uuid references auth.users(id), renewal_on date,
 relationship text not null default 'stable' check (relationship in ('strong','stable','strained','critical')),
 satisfaction numeric(2,1) check (satisfaction between 1 and 5),
 is_sample boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique (organization_id,name));
create table public.business_intel_account_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 account_id uuid not null references public.business_intel_accounts(id) on delete cascade,
 kind text not null check (kind in ('incident','commitment','note')),
 title text not null check (char_length(title) between 3 and 160),
 severity text not null default 'low' check (severity in ('low','medium','high')),
 due_on date, status text not null default 'open' check (status in ('open','done')),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now());
create table public.business_intel_health_snapshots (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 account_id uuid not null references public.business_intel_accounts(id) on delete cascade,
 risk integer check (risk between 0 and 100), level text not null, coverage integer not null,
 factors jsonb not null, computed_at timestamptz not null default now());
create index on public.business_intel_health_snapshots(account_id,computed_at desc);

-- F2.3 Talent Match (reuses competency keys from Garciloga Skills).
create table public.business_intel_positions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check (char_length(title) between 2 and 120),
 kind text not null default 'position' check (kind in ('position','project')),
 requirements jsonb not null check (jsonb_typeof(requirements)='array'), open boolean not null default true,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now());
create table public.business_intel_talent_profiles (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 current_title text not null default '' check (char_length(current_title)<=120),
 target_position_id uuid references public.business_intel_positions(id) on delete set null,
 competencies jsonb not null default '{}', mobility_consent boolean not null default false,
 updated_at timestamptz not null default now(), primary key (organization_id,user_id));
create table public.business_intel_talent_reviews (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 position_id uuid not null references public.business_intel_positions(id) on delete cascade,
 fit integer not null check (fit between 0 and 100), gaps jsonb not null,
 decision text not null check (decision in ('recommend_development','discuss_mobility','not_now')),
 note text not null default '' check (char_length(note)<=2000),
 reviewer_id uuid not null references auth.users(id), created_at timestamptz not null default now());

-- F2.4 Process Intelligence
create table public.business_intel_processes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check (char_length(name) between 3 and 120), owner_id uuid references auth.users(id),
 lower_is_better boolean not null default true, created_at timestamptz not null default now(), unique (organization_id,name));
create table public.business_intel_process_metrics (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 process_id uuid not null references public.business_intel_processes(id) on delete cascade,
 metric text not null check (metric ~ '^[a-z0-9_]{2,60}$'), value numeric not null, period_start date not null,
 stage text not null default '' check (char_length(stage)<=60),
 source text not null check (source in ('manual','import','adapter')), created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now());
create index on public.business_intel_process_metrics(process_id,metric,period_start);
create table public.business_intel_root_causes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 process_id uuid not null references public.business_intel_processes(id) on delete cascade,
 category text not null check (char_length(category) between 2 and 80),
 description text not null check (char_length(description) between 3 and 2000),
 root_cause text not null default '' check (char_length(root_cause)<=2000),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now());

-- F2.5 Voice
create table public.business_intel_voice_rules (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 theme text not null check (theme ~ '^[a-z0-9_]{2,40}$'), keywords text[] not null check (cardinality(keywords) between 1 and 20),
 active boolean not null default true, created_at timestamptz not null default now(), unique (organization_id,theme));
create table public.business_intel_feedback (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 kind text not null check (kind in ('feedback','survey','comment','feature_request')),
 body text not null check (char_length(body) between 3 and 4000), rating smallint check (rating between 1 and 5),
 theme text, theme_source text not null default 'none' check (theme_source in ('none','rule','manual')),
 impact smallint not null default 3 check (impact between 1 and 5),
 account_id uuid references public.business_intel_accounts(id) on delete set null,
 ticket_ref text not null default '' check (char_length(ticket_ref)<=120),
 status text not null default 'new' check (status in ('new','triaged','planned','in_progress','done','declined')),
 submitted_by uuid not null references auth.users(id), created_at timestamptz not null default now());
create index on public.business_intel_feedback(organization_id,created_at desc);

-- F2.6 Business Services
create table public.business_intel_service_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 service_key text not null check (service_key in ('support_audit','operations_diagnostic','process_optimization','onboarding_design','competency_assessment','team_leader_consulting','retention_diagnostic','kpi_setup')),
 diagnostic jsonb not null default '{}', notes text not null default '' check (char_length(notes)<=2000),
 state text not null default 'requested' check (state in ('requested','diagnosing','quoted','approved','rejected','in_progress','delivered','closed','cancelled')),
 consultant_id uuid references auth.users(id), satisfaction smallint check (satisfaction between 1 and 5),
 satisfaction_note text not null default '' check (char_length(satisfaction_note)<=2000),
 renewal_requested boolean not null default false,
 requested_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.business_intel_quotes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 request_id uuid not null references public.business_intel_service_requests(id) on delete cascade,
 currency text not null default 'USD' check (currency='USD'),
 subtotal_cents integer not null check (subtotal_cents>=0), discount_cents integer not null check (discount_cents>=0),
 total_cents integer not null check (total_cents=subtotal_cents-discount_cents), estimated_days integer not null,
 status text not null default 'proposed' check (status in ('proposed','approved','rejected','superseded')),
 billing_status text not null default 'not_billed' check (billing_status='not_billed'),
 decided_by uuid references auth.users(id), created_by uuid not null references auth.users(id), created_at timestamptz not null default now());
create table public.business_intel_service_milestones (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 request_id uuid not null references public.business_intel_service_requests(id) on delete cascade,
 title text not null check (char_length(title) between 3 and 160), kind text not null default 'milestone' check (kind in ('milestone','deliverable','report')),
 owner_id uuid references auth.users(id), due_on date, status text not null default 'pending' check (status in ('pending','done')),
 document_url text check (document_url is null or document_url ~ '^https://'),
 created_at timestamptz not null default now());

-- RLS: enable on all, SELECT for leads (and self-scoped rows); no direct writes.
do $$ declare t text; begin
 foreach t in array array['business_intel_settings','business_intel_audit_log','business_intel_events','business_intel_actions',
  'business_intel_quality_templates','business_intel_quality_audits','business_intel_accounts','business_intel_account_events',
  'business_intel_health_snapshots','business_intel_positions','business_intel_talent_profiles','business_intel_talent_reviews',
  'business_intel_processes','business_intel_process_metrics','business_intel_root_causes','business_intel_voice_rules',
  'business_intel_feedback','business_intel_service_requests','business_intel_quotes','business_intel_service_milestones'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon',t);
  execute format('revoke insert,update,delete on public.%I from authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop; end $$;

create policy bi_settings_admin on public.business_intel_settings for select to authenticated using (business_intel_private.is_admin(organization_id));
create policy bi_audit_admin on public.business_intel_audit_log for select to authenticated using (business_intel_private.is_admin(organization_id));
create policy bi_events_admin on public.business_intel_events for select to authenticated using (business_intel_private.is_admin(organization_id));
do $$ declare t text; begin
 foreach t in array array['business_intel_actions','business_intel_quality_templates','business_intel_accounts','business_intel_account_events',
  'business_intel_health_snapshots','business_intel_positions','business_intel_processes','business_intel_process_metrics',
  'business_intel_root_causes','business_intel_voice_rules','business_intel_feedback','business_intel_service_requests',
  'business_intel_quotes','business_intel_service_milestones'] loop
  execute format('create policy bi_lead_read on public.%I for select to authenticated using (business_intel_private.is_lead(organization_id))',t);
 end loop; end $$;
-- Self-scoped reads: an audited agent sees own audits; a person sees own talent profile and reviews;
-- a submitter sees own feedback; open positions visible to all members (mobility opportunities).
create policy bi_quality_read on public.business_intel_quality_audits for select to authenticated
 using (business_intel_private.is_lead(organization_id) or (agent_id=(select auth.uid()) and business_intel_private.member_role(organization_id) is not null));
create policy bi_talent_profile_read on public.business_intel_talent_profiles for select to authenticated
 using (business_intel_private.is_lead(organization_id) or (user_id=(select auth.uid()) and business_intel_private.member_role(organization_id) is not null));
create policy bi_talent_review_read on public.business_intel_talent_reviews for select to authenticated
 using (business_intel_private.is_lead(organization_id) or (user_id=(select auth.uid()) and business_intel_private.member_role(organization_id) is not null));
create policy bi_feedback_own on public.business_intel_feedback for select to authenticated
 using (submitted_by=(select auth.uid()) and business_intel_private.member_role(organization_id) is not null);
create policy bi_positions_open on public.business_intel_positions for select to authenticated
 using (open and business_intel_private.member_role(organization_id) is not null);

-- Configurable retention: deletes feedback / audit log older than the org's retention window.
create or replace function public.business_intel_apply_retention(p_org uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare days integer; n integer:=0; c integer; begin
 select retention_days into days from public.business_intel_settings where organization_id=p_org;
 if days is null then return 0; end if;
 delete from public.business_intel_feedback where organization_id=p_org and created_at<now()-make_interval(days=>days); get diagnostics c=row_count; n:=n+c;
 delete from public.business_intel_audit_log where organization_id=p_org and created_at<now()-make_interval(days=>days); get diagnostics c=row_count; n:=n+c;
 return n; end $$;
revoke all on function public.business_intel_apply_retention(uuid) from public,anon,authenticated;
grant execute on function public.business_intel_apply_retention(uuid) to service_role;
