-- Garciloga Background Screening 360 · independent, multi-company platform layer.
-- Extends the merged foundation (20261118184000, 20261120090000, 20261120100000) without removing it:
--   * module roles + per-operator license (existing 'screening' entitlement / seats via org_module_access)
--   * investigator organizations -> client companies -> cases (strict isolation by organization and client)
--   * country / jurisdiction policies (sensitive checks stay OFF until a legal review is recorded)
--   * service catalog, packages, credits, idempotent usage ledger, quotes (NO prices are seeded)
--   * candidate dossier (declarations), clarifications, references, contact attempts, documents review
--   * operations workflow (12 configurable states), assignment, QA, reports with authenticity code
--   * integrations registry: every connector starts as 'pending_configuration'; nothing is simulated
-- No automatic hiring decisions, reliability scores or rankings of people are produced anywhere.
begin;

-- ───────────────────────── Settings, roles, clients ─────────────────────────
create table if not exists public.screening_org_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 default_country text not null default 'MX' check (default_country ~ '^[A-Z]{2}$'),
 currency text not null default 'MXN' check (currency ~ '^[A-Z]{3}$'),
 locale text not null default 'es' check (locale in ('es','en','pt','fr')),
 timezone text not null default 'America/Mexico_City' check (char_length(timezone) between 3 and 64),
 contract_active boolean not null default true,
 contract_valid_until timestamptz,
 brand_name text check (char_length(brand_name) <= 120),
 brand_logo_url text check (brand_logo_url is null or brand_logo_url ~ '^https://[^[:space:]]{4,400}$'),
 brand_primary_color text check (brand_primary_color is null or brand_primary_color ~ '^#[0-9a-fA-F]{6}$'),
 report_footer text check (char_length(report_footer) <= 400),
 white_label boolean not null default false,
 require_qa boolean not null default true,
 auto_assign boolean not null default false,
 sla_default_days integer not null default 5 check (sla_default_days between 1 and 90),
 retention_days integer not null default 365 check (retention_days between 30 and 3650),
 monthly_case_limit integer check (monthly_case_limit is null or monthly_case_limit between 1 and 100000),
 tax_rate_bp integer not null default 0 check (tax_rate_bp between 0 and 5000),
 billing_mode text not null default 'per_case' check (billing_mode in
  ('per_operator','per_case','per_check','credits','volume_subscription','enterprise_contract','managed_service','white_label')),
 real_charges_enabled boolean not null default false,
 is_demo boolean not null default false,
 updated_at timestamptz not null default now()
);

create table if not exists public.screening_operators (
 organization_id uuid not null,
 user_id uuid not null,
 role text not null check (role in ('owner','admin','supervisor','investigator','document_analyst','qa_reviewer')),
 active boolean not null default true,
 max_open_cases integer not null default 25 check (max_open_cases between 1 and 500),
 available boolean not null default true,
 extra_permissions text[] not null default '{}',
 revoked_permissions text[] not null default '{}',
 created_at timestamptz not null default now(),
 primary key (organization_id,user_id),
 foreign key (organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

create table if not exists public.screening_clients (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 2 and 160),
 tax_id text check (char_length(tax_id) <= 40),
 country text not null default 'MX' check (country ~ '^[A-Z]{2}$'),
 contact_email text check (contact_email is null or char_length(contact_email) between 5 and 254),
 active boolean not null default true,
 credit_balance integer not null default 0 check (credit_balance >= 0),
 monthly_case_limit integer check (monthly_case_limit is null or monthly_case_limit between 1 and 100000),
 created_at timestamptz not null default now(),
 unique (organization_id,id),
 unique (organization_id,name)
);

-- External client users authenticate with their own Garciloga login, but are NOT organization members
-- and consume no seats. They only reach data through SECURITY DEFINER portal RPCs.
create table if not exists public.screening_client_users (
 organization_id uuid not null,
 client_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 active boolean not null default true,
 can_request boolean not null default true,
 can_download boolean not null default true,
 can_view_billing boolean not null default false,
 created_at timestamptz not null default now(),
 primary key (client_id,user_id),
 foreign key (organization_id,client_id) references public.screening_clients(organization_id,id) on delete cascade
);

create table if not exists public.screening_client_invites (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 client_id uuid not null,
 email text not null check (char_length(email) between 5 and 254),
 token_sha256 text not null unique check (token_sha256 ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 accepted_at timestamptz,
 accepted_by uuid,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 foreign key (organization_id,client_id) references public.screening_clients(organization_id,id) on delete cascade
);

-- ───────────────────────── Catalog, jurisdictions, packages ─────────────────────────
alter table public.screening_checks drop constraint if exists screening_checks_check_type_check;
alter table public.screening_checks add constraint screening_checks_check_type_check check (check_type in (
 'identity','curp','nss','imss_weeks','employment','references','education','professional_license',
 'certifications','work_authorization','declared_address','clarifications',
 'national_id','passport','foreign_resident_id','academic_degree',
 'criminal_record','judicial_record','police_record','administrative_record'));
alter table public.screening_checks drop constraint if exists screening_checks_state_check;
alter table public.screening_checks add constraint screening_checks_state_check check (state in
 ('not_started','awaiting_candidate','in_review','pending_external','verified','declared_only','discrepant',
  'inconclusive','disputed','not_applicable'));
alter table public.screening_checks drop constraint if exists screening_checks_evidence_source_check;
alter table public.screening_checks add constraint screening_checks_evidence_source_check check (evidence_source in
 ('candidate_document','official_portal','reference_contact','professional_record','interview','other',
  'authorized_provider','institution_confirmation','official_document'));

create table if not exists public.screening_jurisdiction_policies (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 country text not null check (country ~ '^[A-Z]{2}$'),
 check_type text not null,
 allowed boolean not null default false,
 legal_basis text check (char_length(legal_basis) <= 600),
 legal_reviewed_by text check (char_length(legal_reviewed_by) <= 160),
 legal_reviewed_at timestamptz,
 retention_days integer check (retention_days is null or retention_days between 30 and 3650),
 consent_clause text check (char_length(consent_clause) <= 1200),
 cross_border_transfer_allowed boolean not null default false,
 updated_at timestamptz not null default now(),
 unique (organization_id,country,check_type),
 -- A sensitive record check can only be allowed with a documented legal basis and review.
 check (not allowed or check_type not in ('criminal_record','judicial_record','police_record','administrative_record')
   or (legal_reviewed_at is not null and char_length(btrim(coalesce(legal_basis,''))) >= 20))
);

create table if not exists public.screening_services (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 code text not null check (code ~ '^[a-z0-9_]{2,40}$'),
 name text not null check (char_length(btrim(name)) between 2 and 120),
 check_type text not null,
 country text check (country is null or country ~ '^[A-Z]{2}$'),
 price_cents bigint check (price_cents is null or price_cents >= 0),
 currency text not null default 'MXN' check (currency ~ '^[A-Z]{3}$'),
 provider_cost_cents bigint check (provider_cost_cents is null or provider_cost_cents >= 0),
 credit_cost integer not null default 1 check (credit_cost between 0 and 1000),
 sla_days integer not null default 5 check (sla_days between 1 and 90),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique (organization_id,code)
);

create table if not exists public.screening_packages (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 client_id uuid,
 name text not null check (char_length(btrim(name)) between 2 and 120),
 service_codes text[] not null check (cardinality(service_codes) between 1 and 20),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique (organization_id,id),
 foreign key (organization_id,client_id) references public.screening_clients(organization_id,id) on delete cascade
);

create table if not exists public.screening_volume_discounts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 min_units integer not null check (min_units between 2 and 1000000),
 percent_bp integer not null check (percent_bp between 1 and 9000),
 unique (organization_id,min_units)
);

-- ───────────────────────── Case dossier extensions ─────────────────────────
alter table public.screening_cases alter column created_by drop not null;
alter table public.screening_cases
 add column if not exists client_id uuid,
 add column if not exists country text not null default 'MX',
 add column if not exists priority text not null default 'normal',
 add column if not exists due_at timestamptz,
 add column if not exists assigned_to uuid,
 add column if not exists workflow_status text not null default 'pending_consent',
 add column if not exists package_id uuid,
 add column if not exists external_ref text,
 add column if not exists requested_by_client_user uuid,
 add column if not exists portal_expires_at timestamptz,
 add column if not exists qa_reviewed_by uuid,
 add column if not exists qa_reviewed_at timestamptz,
 add column if not exists is_demo boolean not null default false,
 add column if not exists client_visible boolean not null default true;
do $$ begin
 alter table public.screening_cases add constraint screening_cases_country_chk check (country ~ '^[A-Z]{2}$');
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.screening_cases add constraint screening_cases_priority_chk check (priority in ('low','normal','high','urgent'));
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.screening_cases add constraint screening_cases_workflow_chk check (workflow_status in
  ('received','pending_consent','pending_documents','started','in_progress','pending_external',
   'needs_clarification','quality_review','completed','inconclusive','cancelled','archived'));
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.screening_cases add constraint screening_cases_external_ref_chk check (external_ref is null or char_length(external_ref) <= 80);
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.screening_cases add constraint screening_cases_client_fk foreign key (organization_id,client_id)
  references public.screening_clients(organization_id,id);
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.screening_cases add constraint screening_cases_assignee_fk foreign key (organization_id,assigned_to)
  references public.organization_memberships(organization_id,user_id);
exception when duplicate_object then null; end $$;
create index if not exists screening_cases_client_idx on public.screening_cases(organization_id,client_id,created_at desc);
create index if not exists screening_cases_assignee_idx on public.screening_cases(organization_id,assigned_to,workflow_status);
create index if not exists screening_cases_due_idx on public.screening_cases(organization_id,due_at) where workflow_status not in ('completed','inconclusive','cancelled','archived');

update public.screening_cases set workflow_status = case
  when status='awaiting_consent' then 'pending_consent'
  when status='in_review' then 'in_progress'
  when status='needs_clarification' then 'needs_clarification'
  when status='reviewed' then 'completed'
  else 'cancelled' end
 where workflow_status='pending_consent' and status<>'awaiting_consent';

alter table public.screening_checks
 add column if not exists assigned_to uuid,
 add column if not exists due_at timestamptz,
 add column if not exists service_code text,
 add column if not exists source_name text check (char_length(source_name) <= 160),
 add column if not exists source_consulted_at timestamptz,
 add column if not exists valid_until date,
 add column if not exists discrepancy_note text check (char_length(discrepancy_note) <= 600),
 add column if not exists purpose_justification text check (char_length(purpose_justification) <= 600),
 add column if not exists client_visible boolean not null default true;
do $$ begin
 alter table public.screening_checks add constraint screening_checks_assignee_fk foreign key (organization_id,assigned_to)
  references public.organization_memberships(organization_id,user_id);
exception when duplicate_object then null; end $$;

alter table public.screening_audit_events drop constraint if exists screening_audit_events_event_kind_check;
alter table public.screening_audit_events add constraint screening_audit_events_event_kind_check check (event_kind ~ '^[a-z_]{3,40}$');
alter table public.screening_audit_events drop constraint if exists screening_audit_events_actor_kind_check;
alter table public.screening_audit_events add constraint screening_audit_events_actor_kind_check
 check (actor_kind in ('candidate','reviewer','system','client','referee'));

create table if not exists public.screening_declarations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 kind text not null check (kind in ('identity','employment','education','reference','certification','professional_license','other')),
 data jsonb not null check (jsonb_typeof(data)='object' and pg_column_size(data) <= 4096),
 source text not null check (source in ('candidate','operator','import')),
 status text not null default 'declared' check (status in ('declared','verified','discrepant','withdrawn')),
 version integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (organization_id,id),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade
);
create index if not exists screening_declarations_case_idx on public.screening_declarations(case_id,kind);

create table if not exists public.screening_clarifications (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 check_type text,
 requested_by_kind text not null check (requested_by_kind in ('reviewer','candidate','client')),
 addressed_to text not null check (addressed_to in ('candidate','client','operator')),
 kind text not null default 'clarification' check (kind in ('clarification','rectification')),
 question text not null check (char_length(btrim(question)) between 5 and 1200),
 response text check (char_length(response) <= 2000),
 status text not null default 'open' check (status in ('open','answered','closed')),
 due_at timestamptz,
 created_at timestamptz not null default now(),
 answered_at timestamptz,
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade
);
create index if not exists screening_clarifications_case_idx on public.screening_clarifications(case_id,status);

create table if not exists public.screening_comments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 author_id uuid not null,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade,
 foreign key (organization_id,author_id) references public.organization_memberships(organization_id,user_id)
);

create table if not exists public.screening_reference_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 declaration_id uuid,
 referee_name text not null check (char_length(btrim(referee_name)) between 2 and 160),
 referee_email text check (referee_email is null or char_length(referee_email) between 5 and 254),
 referee_phone text check (char_length(referee_phone) <= 40),
 company text not null check (char_length(btrim(company)) between 2 and 160),
 token_sha256 text not null unique check (token_sha256 ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 status text not null default 'draft' check (status in ('draft','sent','responded','verified','expired','cancelled')),
 reminders_sent integer not null default 0 check (reminders_sent between 0 and 10),
 last_sent_at timestamptz,
 response jsonb check (response is null or (jsonb_typeof(response)='object' and pg_column_size(response) <= 4096)),
 responded_at timestamptz,
 discrepancy_note text check (char_length(discrepancy_note) <= 600),
 verified_by uuid,
 verified_at timestamptz,
 created_at timestamptz not null default now(),
 unique (organization_id,id),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade
);
create index if not exists screening_refs_case_idx on public.screening_reference_requests(case_id);

create table if not exists public.screening_contact_attempts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 reference_id uuid,
 channel text not null check (channel in ('phone','email','in_person','video','other')),
 outcome text not null check (outcome in ('reached','no_answer','wrong_contact','refused','left_message','scheduled')),
 notes text check (char_length(notes) <= 600),
 attempted_by uuid not null,
 attempted_at timestamptz not null default now(),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade,
 foreign key (organization_id,reference_id) references public.screening_reference_requests(organization_id,id) on delete cascade
);

create table if not exists public.screening_privacy_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 kind text not null check (kind in ('access','rectification','cancellation','opposition','portability','other')),
 detail text check (char_length(detail) <= 1200),
 status text not null default 'open' check (status in ('open','in_progress','resolved','rejected')),
 resolution text check (char_length(resolution) <= 1200),
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade
);

-- Documents: candidate uploads, hash dedupe, classification, versioning and manual review.
alter table public.screening_evidence_files alter column uploaded_by drop not null;
alter table public.screening_evidence_files
 add column if not exists sha256 text check (sha256 is null or sha256 ~ '^[a-f0-9]{64}$'),
 add column if not exists doc_type text check (doc_type is null or doc_type ~ '^[a-z_]{2,40}$'),
 add column if not exists review_status text not null default 'pending',
 add column if not exists review_note text check (char_length(review_note) <= 600),
 add column if not exists reviewed_by uuid,
 add column if not exists reviewed_at timestamptz,
 add column if not exists expires_on date,
 add column if not exists version integer not null default 1,
 add column if not exists supersedes uuid,
 add column if not exists uploaded_by_kind text not null default 'reviewer',
 add column if not exists extracted_fields jsonb check (extracted_fields is null or (jsonb_typeof(extracted_fields)='object' and pg_column_size(extracted_fields)<=4096)),
 add column if not exists signature_ok boolean;
do $$ begin
 alter table public.screening_evidence_files add constraint screening_evidence_review_chk check (review_status in ('pending','accepted','rejected','correction_requested'));
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.screening_evidence_files add constraint screening_evidence_uploader_chk check (uploaded_by_kind in ('reviewer','candidate'));
exception when duplicate_object then null; end $$;
create index if not exists screening_evidence_sha_idx on public.screening_evidence_files(case_id,sha256);

create table if not exists public.screening_reports (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 version integer not null,
 authenticity_code text not null unique check (authenticity_code ~ '^GS-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$'),
 content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
 snapshot jsonb not null,
 template text not null default 'standard' check (template in ('standard','executive','white_label')),
 issued_by uuid not null,
 client_visible boolean not null default true,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 unique (case_id,version),
 foreign key (organization_id,case_id) references public.screening_cases(organization_id,id) on delete cascade
);

-- ───────────────────────── Billing (idempotent ledger, credits, quotes) ─────────────────────────
create table if not exists public.screening_usage_ledger (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 client_id uuid,
 case_id uuid,
 service_code text,
 kind text not null check (kind in ('charge','credit_purchase','credit_consumption','refund','adjustment')),
 credits integer not null default 0,
 amount_cents bigint,
 provider_cost_cents bigint,
 currency text not null check (currency ~ '^[A-Z]{3}$'),
 status text not null default 'test' check (status in ('pending_pricing','test','manual','posted','void')),
 idempotency_key text not null check (char_length(idempotency_key) between 6 and 160),
 note text check (char_length(note) <= 400),
 created_by uuid,
 created_at timestamptz not null default now(),
 unique (organization_id,idempotency_key)
);
create index if not exists screening_ledger_client_idx on public.screening_usage_ledger(organization_id,client_id,created_at desc);

create table if not exists public.screening_quotes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 client_id uuid,
 items jsonb not null check (jsonb_typeof(items)='array'),
 subtotal_cents bigint,
 discount_cents bigint,
 tax_cents bigint,
 total_cents bigint,
 currency text not null,
 status text not null default 'draft' check (status in ('draft','sent','accepted','expired','cancelled')),
 valid_until date not null,
 missing_prices boolean not null default false,
 created_by uuid not null,
 created_at timestamptz not null default now()
);

-- ───────────────────────── Integrations registry ─────────────────────────
create table if not exists public.screening_integrations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 adapter_key text not null check (adapter_key ~ '^[a-z0-9_]{3,60}$'),
 name text not null check (char_length(btrim(name)) between 2 and 120),
 country text check (country is null or country ~ '^[A-Z]{2}$'),
 verification_type text not null check (verification_type in ('identity','document','education','references','records','ocr')),
 provider text not null check (char_length(btrim(provider)) between 2 and 120),
 -- Name of the server-side secret (environment variable). The credential itself is never stored here.
 credential_ref text check (credential_ref is null or credential_ref ~ '^[A-Z][A-Z0-9_]{2,80}$'),
 legal_authorization_ref text check (char_length(legal_authorization_ref) <= 300),
 status text not null default 'pending_configuration'
  check (status in ('pending_configuration','configured_disabled','active','error','suspended')),
 rate_limit_per_minute integer not null default 10 check (rate_limit_per_minute between 1 and 6000),
 cost_per_query_cents bigint check (cost_per_query_cents is null or cost_per_query_cents >= 0),
 max_retries integer not null default 2 check (max_retries between 0 and 5),
 alert_email text check (alert_email is null or char_length(alert_email) between 5 and 254),
 last_test_at timestamptz,
 last_test_ok boolean,
 updated_at timestamptz not null default now(),
 unique (organization_id,adapter_key),
 check (status <> 'active' or (credential_ref is not null and char_length(btrim(coalesce(legal_authorization_ref,''))) >= 5))
);

create table if not exists public.screening_integration_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 integration_id uuid not null references public.screening_integrations(id) on delete cascade,
 kind text not null check (kind in ('connection_test','query','webhook','config_change','alert')),
 ok boolean not null,
 detail text check (char_length(detail) <= 400),
 actor_id uuid,
 created_at timestamptz not null default now()
);

create table if not exists public.screening_security_incidents (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 severity text not null check (severity in ('low','medium','high','critical')),
 description text not null check (char_length(btrim(description)) between 10 and 2000),
 status text not null default 'open' check (status in ('open','contained','resolved')),
 reported_by uuid not null,
 created_at timestamptz not null default now(),
 resolved_at timestamptz
);

-- ───────────────────────── Authorization helpers ─────────────────────────
-- Module role of the signed-in user. Requires: active membership, active screening contract and the
-- 'screening' entitlement (per operator seat when the entitlement has a seat limit). Owner/admin of the
-- company are implicit module admins; other people need an explicit screening_operators row.
create or replace function codezero_private.screening_operator_role(p_org uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid := (select auth.uid()); v_member text; v_role text; v_ok boolean;
begin
 if v_uid is null or p_org is null then return null; end if;
 select m.role into v_member from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=v_uid and m.active;
 if not found then return null; end if;
 if not codezero_private.departure_access_allowed(p_org) then return null; end if;
 select s.contract_active and (s.contract_valid_until is null or s.contract_valid_until>now()) into v_ok
  from public.screening_org_settings s where s.organization_id=p_org;
 if v_ok is false then return null; end if;
 if not codezero_private.org_module_access(p_org,v_uid,'screening') then return null; end if;
 select o.role into v_role from public.screening_operators o
  where o.organization_id=p_org and o.user_id=v_uid and o.active;
 if v_role is not null then return v_role; end if;
 if v_member in ('owner','admin') then return v_member; end if;
 return null;
end $$;

create or replace function codezero_private.screening_can(p_org uuid,p_perm text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_role text := codezero_private.screening_operator_role(p_org); o public.screening_operators; v_base text[];
begin
 if v_role is null then return false; end if;
 select * into o from public.screening_operators where organization_id=p_org and user_id=(select auth.uid());
 v_base := case v_role
  when 'owner' then array['case.read','case.write','check.update','assign','qa','report.issue','reference.manage','document.review','metrics.read','config','billing','clients','integrations']
  when 'admin' then array['case.read','case.write','check.update','assign','qa','report.issue','reference.manage','document.review','metrics.read','config','billing','clients','integrations']
  when 'supervisor' then array['case.read','case.write','check.update','assign','qa','report.issue','reference.manage','document.review','metrics.read']
  when 'investigator' then array['case.read','case.write','check.update','reference.manage','document.review']
  when 'document_analyst' then array['case.read','check.update','document.review']
  when 'qa_reviewer' then array['case.read','qa','report.issue','metrics.read']
  else array[]::text[] end;
 if o.user_id is not null and p_perm = any(o.extra_permissions) then return true; end if;
 if v_role <> 'owner' and o.user_id is not null and p_perm = any(o.revoked_permissions) then return false; end if;
 return p_perm = any(v_base);
end $$;

-- Investigators and document analysts see cases assigned to them (case or check) or still unassigned.
create or replace function codezero_private.screening_case_visible(p_org uuid,p_case uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_role text := codezero_private.screening_operator_role(p_org);
begin
 if v_role is null or not codezero_private.screening_can(p_org,'case.read') then return false; end if;
 if v_role not in ('investigator','document_analyst') then return true; end if;
 return exists(select 1 from public.screening_cases c where c.id=p_case and c.organization_id=p_org
   and (c.assigned_to is null or c.assigned_to=(select auth.uid())))
  or exists(select 1 from public.screening_checks k where k.case_id=p_case and k.assigned_to=(select auth.uid()));
end $$;

create or replace function codezero_private.screening_client_access(p_client uuid,p_perm text default 'read')
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.screening_client_users u join public.screening_clients c on c.id=u.client_id
  join public.screening_org_settings s on s.organization_id=c.organization_id
  where u.client_id=p_client and u.user_id=(select auth.uid()) and u.active and c.active
   and s.contract_active and (s.contract_valid_until is null or s.contract_valid_until>now())
   and (p_perm='read' or (p_perm='request' and u.can_request) or (p_perm='download' and u.can_download)
        or (p_perm='billing' and u.can_view_billing)))
$$;

create or replace function codezero_private.screening_audit(p_org uuid,p_case uuid,p_kind text,p_actor_kind text,p_check text default null,p_summary text default null)
returns void language sql security definer set search_path='' as $$
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,check_type,summary)
 values(p_org,p_case,p_kind,(select auth.uid()),p_actor_kind,p_check,left(p_summary,400))
$$;

-- sha256() is core since PG11 (same hashing as the foundation consent tokens).
create or replace function codezero_private.screening_token_hash(p_token text)
returns text language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(p_token,'UTF8')),'hex')
$$;
create or replace function codezero_private.screening_new_token()
returns text language sql volatile set search_path='' as $$
 select replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')
$$;

-- Workflow sync: the legacy `status` column keeps driving consent logic; workflow_status mirrors it.
create or replace function codezero_private.screening_case_workflow_sync()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.consent_state='granted' and old.consent_state<>'granted' then
  new.portal_expires_at := now()+interval '60 days';
  if new.workflow_status in ('pending_consent','received') then new.workflow_status := 'pending_documents'; end if;
 end if;
 if new.status='cancelled' and new.workflow_status not in ('cancelled','archived') then new.workflow_status := 'cancelled'; end if;
 if new.status='needs_clarification' and new.workflow_status not in ('needs_clarification','quality_review') then new.workflow_status := 'needs_clarification'; end if;
 if new.status='reviewed' and new.workflow_status not in ('completed','inconclusive','archived') then new.workflow_status := 'completed'; end if;
 return new;
end $$;
drop trigger if exists screening_case_workflow_sync on public.screening_cases;
create trigger screening_case_workflow_sync before update on public.screening_cases
 for each row execute function codezero_private.screening_case_workflow_sync();

-- Any redaction (manual, withdrawal sweep or retention) also wipes the extended dossier.
create or replace function codezero_private.screening_redaction_cascade()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.redacted_at is not null and old.redacted_at is null then
  delete from public.screening_declarations where case_id=new.id;
  update public.screening_reference_requests set referee_name='Datos retirados',referee_email=null,referee_phone=null,
   company='Datos retirados',response=null,discrepancy_note=null where case_id=new.id;
  update public.screening_contact_attempts set notes=null where case_id=new.id;
  update public.screening_clarifications set question='Datos retirados',response=null where case_id=new.id;
  delete from public.screening_comments where case_id=new.id;
  update public.screening_privacy_requests set detail=null where case_id=new.id;
  update public.screening_evidence_files set extracted_fields=null,review_note=null where case_id=new.id;
  update public.screening_checks set discrepancy_note=null,purpose_justification=null where case_id=new.id;
  update public.screening_reports set snapshot=jsonb_build_object('redacted',true) where case_id=new.id;
 end if;
 return new;
end $$;
drop trigger if exists screening_redaction_cascade on public.screening_cases;
create trigger screening_redaction_cascade after update of redacted_at on public.screening_cases
 for each row execute function codezero_private.screening_redaction_cascade();

-- ───────────────────────── RLS (operators read through roles; clients/candidates via RPC only) ─────────────────────────
do $$ declare t text; begin
 foreach t in array array['screening_org_settings','screening_operators','screening_clients','screening_client_users',
  'screening_client_invites','screening_jurisdiction_policies','screening_services','screening_packages',
  'screening_volume_discounts','screening_declarations','screening_clarifications','screening_comments',
  'screening_reference_requests','screening_contact_attempts','screening_privacy_requests','screening_reports',
  'screening_usage_ledger','screening_quotes','screening_integrations','screening_integration_events',
  'screening_security_incidents'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from public,anon,authenticated', t);
 end loop;
end $$;
grant select on public.screening_org_settings,public.screening_operators,public.screening_clients,public.screening_client_users,
 public.screening_jurisdiction_policies,public.screening_services,public.screening_packages,public.screening_volume_discounts,
 public.screening_declarations,public.screening_clarifications,public.screening_comments,public.screening_reference_requests,
 public.screening_contact_attempts,public.screening_privacy_requests,public.screening_reports,public.screening_usage_ledger,
 public.screening_quotes,public.screening_integrations,public.screening_integration_events,public.screening_security_incidents
 to authenticated;

-- Organization-wide configuration readable by any module operator.
do $$ declare t text; begin
 foreach t in array array['screening_org_settings','screening_operators','screening_clients','screening_jurisdiction_policies',
  'screening_services','screening_packages','screening_volume_discounts'] loop
  execute format('drop policy if exists %I on public.%I', t||'_operator_read', t);
  execute format('create policy %I on public.%I for select to authenticated using (codezero_private.screening_can(organization_id,''case.read''))', t||'_operator_read', t);
 end loop;
 foreach t in array array['screening_client_users','screening_usage_ledger','screening_quotes'] loop
  execute format('drop policy if exists %I on public.%I', t||'_billing_read', t);
  execute format('create policy %I on public.%I for select to authenticated using (codezero_private.screening_can(organization_id,''clients'') or codezero_private.screening_can(organization_id,''billing''))', t||'_billing_read', t);
 end loop;
 foreach t in array array['screening_integrations','screening_integration_events','screening_security_incidents'] loop
  execute format('drop policy if exists %I on public.%I', t||'_config_read', t);
  execute format('create policy %I on public.%I for select to authenticated using (codezero_private.screening_can(organization_id,''integrations'') or codezero_private.screening_can(organization_id,''config''))', t||'_config_read', t);
 end loop;
 -- Case-scoped data follows the case visibility rule.
 foreach t in array array['screening_declarations','screening_clarifications','screening_comments','screening_reference_requests',
  'screening_contact_attempts','screening_privacy_requests','screening_reports'] loop
  execute format('drop policy if exists %I on public.%I', t||'_case_read', t);
  execute format('create policy %I on public.%I for select to authenticated using (codezero_private.screening_case_visible(organization_id,case_id))', t||'_case_read', t);
 end loop;
 foreach t in array array['screening_cases'] loop
  execute format('drop policy if exists %I on public.%I', t||'_operator_read', t);
  execute format('create policy %I on public.%I for select to authenticated using (codezero_private.screening_case_visible(organization_id,id))', t||'_operator_read', t);
 end loop;
 foreach t in array array['screening_checks','screening_audit_events','screening_evidence_files'] loop
  execute format('drop policy if exists %I on public.%I', t||'_operator_read', t);
  execute format('create policy %I on public.%I for select to authenticated using (codezero_private.screening_case_visible(organization_id,case_id))', t||'_operator_read', t);
 end loop;
end $$;

-- ───────────────────────── Configuration RPCs ─────────────────────────
create or replace function public.screening_settings_save(p_org uuid,p jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 -- The very first save can be done by a company owner/admin holding the module license.
 if not codezero_private.screening_can(p_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p is null or jsonb_typeof(p)<>'object' then raise exception 'SCREENING_INVALID_SETTINGS' using errcode='22023'; end if;
 insert into public.screening_org_settings(organization_id) values(p_org) on conflict do nothing;
 update public.screening_org_settings set
  default_country=coalesce(upper(p->>'default_country'),default_country),
  currency=coalesce(upper(p->>'currency'),currency),
  locale=coalesce(p->>'locale',locale),
  timezone=coalesce(p->>'timezone',timezone),
  brand_name=case when p ? 'brand_name' then nullif(btrim(p->>'brand_name'),'') else brand_name end,
  brand_logo_url=case when p ? 'brand_logo_url' then nullif(btrim(p->>'brand_logo_url'),'') else brand_logo_url end,
  brand_primary_color=case when p ? 'brand_primary_color' then nullif(btrim(p->>'brand_primary_color'),'') else brand_primary_color end,
  report_footer=case when p ? 'report_footer' then nullif(btrim(p->>'report_footer'),'') else report_footer end,
  white_label=coalesce((p->>'white_label')::boolean,white_label),
  require_qa=coalesce((p->>'require_qa')::boolean,require_qa),
  auto_assign=coalesce((p->>'auto_assign')::boolean,auto_assign),
  sla_default_days=coalesce((p->>'sla_default_days')::int,sla_default_days),
  retention_days=coalesce((p->>'retention_days')::int,retention_days),
  monthly_case_limit=case when p ? 'monthly_case_limit' then nullif(p->>'monthly_case_limit','')::int else monthly_case_limit end,
  tax_rate_bp=coalesce((p->>'tax_rate_bp')::int,tax_rate_bp),
  billing_mode=coalesce(p->>'billing_mode',billing_mode),
  -- real_charges_enabled, contract_* and is_demo are not editable here (owner/platform decisions).
  updated_at=now()
 where organization_id=p_org;
 return true;
exception when invalid_text_representation or check_violation then
 raise exception 'SCREENING_INVALID_SETTINGS' using errcode='22023';
end $$;

create or replace function public.screening_operator_save(p_org uuid,p_user uuid,p_role text,p_active boolean,p_max integer,p_extra text[],p_revoked text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare v_allowed text[] := array['case.read','case.write','check.update','assign','qa','report.issue','reference.manage','document.review','metrics.read','config','billing','clients','integrations'];
begin
 if not codezero_private.screening_can(p_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_role not in ('admin','supervisor','investigator','document_analyst','qa_reviewer')
  or not (coalesce(p_extra,'{}') <@ v_allowed) or not (coalesce(p_revoked,'{}') <@ v_allowed)
  or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active)
 then raise exception 'SCREENING_INVALID_OPERATOR' using errcode='22023'; end if;
 if p_user=(select auth.uid()) and not coalesce(p_active,true) then raise exception 'SCREENING_INVALID_OPERATOR' using errcode='22023'; end if;
 insert into public.screening_operators(organization_id,user_id,role,active,max_open_cases,extra_permissions,revoked_permissions)
 values(p_org,p_user,p_role,coalesce(p_active,true),coalesce(p_max,25),coalesce(p_extra,'{}'),coalesce(p_revoked,'{}'))
 on conflict(organization_id,user_id) do update set role=excluded.role,active=excluded.active,
  max_open_cases=excluded.max_open_cases,extra_permissions=excluded.extra_permissions,revoked_permissions=excluded.revoked_permissions;
 return true;
end $$;

create or replace function public.screening_policy_save(p_org uuid,p_country text,p_check text,p_allowed boolean,
 p_legal_basis text,p_reviewed_by text,p_retention integer,p_consent_clause text,p_transfer boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not codezero_private.screening_can(p_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_jurisdiction_policies(organization_id,country,check_type,allowed,legal_basis,legal_reviewed_by,
  legal_reviewed_at,retention_days,consent_clause,cross_border_transfer_allowed)
 values(p_org,upper(p_country),p_check,coalesce(p_allowed,false),nullif(btrim(p_legal_basis),''),nullif(btrim(p_reviewed_by),''),
  case when nullif(btrim(p_reviewed_by),'') is not null then now() end,p_retention,nullif(btrim(p_consent_clause),''),coalesce(p_transfer,false))
 on conflict(organization_id,country,check_type) do update set allowed=excluded.allowed,legal_basis=excluded.legal_basis,
  legal_reviewed_by=excluded.legal_reviewed_by,
  legal_reviewed_at=case when excluded.legal_reviewed_by is null then null
   when excluded.legal_reviewed_by is distinct from public.screening_jurisdiction_policies.legal_reviewed_by then now()
   else coalesce(public.screening_jurisdiction_policies.legal_reviewed_at,now()) end,
  retention_days=excluded.retention_days,consent_clause=excluded.consent_clause,
  cross_border_transfer_allowed=excluded.cross_border_transfer_allowed,updated_at=now();
 return true;
exception when check_violation then raise exception 'SCREENING_LEGAL_REVIEW_REQUIRED' using errcode='22023';
end $$;

create or replace function public.screening_service_save(p_org uuid,p_code text,p_name text,p_check text,p_country text,
 p_price bigint,p_currency text,p_provider_cost bigint,p_credit_cost integer,p_sla integer,p_active boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not codezero_private.screening_can(p_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_services(organization_id,code,name,check_type,country,price_cents,currency,provider_cost_cents,credit_cost,sla_days,active)
 values(p_org,p_code,btrim(p_name),p_check,nullif(upper(p_country),''),p_price,upper(coalesce(p_currency,'MXN')),p_provider_cost,coalesce(p_credit_cost,1),coalesce(p_sla,5),coalesce(p_active,true))
 on conflict(organization_id,code) do update set name=excluded.name,check_type=excluded.check_type,country=excluded.country,
  price_cents=excluded.price_cents,currency=excluded.currency,provider_cost_cents=excluded.provider_cost_cents,
  credit_cost=excluded.credit_cost,sla_days=excluded.sla_days,active=excluded.active;
 if not exists(select 1 from (values('identity'),('curp'),('nss'),('imss_weeks'),('employment'),('references'),('education'),
   ('professional_license'),('certifications'),('work_authorization'),('declared_address'),('clarifications'),('national_id'),
   ('passport'),('foreign_resident_id'),('academic_degree'),('criminal_record'),('judicial_record'),('police_record'),
   ('administrative_record')) v(k) where v.k=p_check)
 then raise exception 'SCREENING_INVALID_SERVICE' using errcode='22023'; end if;
 return true;
exception when check_violation or not_null_violation then raise exception 'SCREENING_INVALID_SERVICE' using errcode='22023';
end $$;

create or replace function public.screening_package_save(p_org uuid,p_id uuid,p_name text,p_codes text[],p_client uuid,p_active boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not codezero_private.screening_can(p_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if exists(select 1 from unnest(p_codes) c where not exists(select 1 from public.screening_services s where s.organization_id=p_org and s.code=c))
 then raise exception 'SCREENING_INVALID_PACKAGE' using errcode='22023'; end if;
 if p_id is null then
  insert into public.screening_packages(organization_id,client_id,name,service_codes,active)
  values(p_org,p_client,btrim(p_name),p_codes,coalesce(p_active,true)) returning id into v_id;
 else
  update public.screening_packages set name=btrim(p_name),service_codes=p_codes,client_id=p_client,active=coalesce(p_active,true)
   where id=p_id and organization_id=p_org returning id into v_id;
  if v_id is null then raise exception 'SCREENING_INVALID_PACKAGE' using errcode='22023'; end if;
 end if;
 return v_id;
exception when check_violation or foreign_key_violation then raise exception 'SCREENING_INVALID_PACKAGE' using errcode='22023';
end $$;

create or replace function public.screening_client_save(p_org uuid,p_id uuid,p_name text,p_tax_id text,p_country text,p_email text,p_active boolean,p_limit integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not codezero_private.screening_can(p_org,'clients') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_id is null then
  insert into public.screening_clients(organization_id,name,tax_id,country,contact_email,active,monthly_case_limit)
  values(p_org,btrim(p_name),nullif(btrim(p_tax_id),''),upper(coalesce(p_country,'MX')),nullif(lower(btrim(p_email)),''),coalesce(p_active,true),p_limit)
  returning id into v_id;
 else
  update public.screening_clients set name=btrim(p_name),tax_id=nullif(btrim(p_tax_id),''),country=upper(coalesce(p_country,country)),
   contact_email=nullif(lower(btrim(p_email)),''),active=coalesce(p_active,active),monthly_case_limit=p_limit
  where id=p_id and organization_id=p_org returning id into v_id;
  if v_id is null then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 end if;
 return v_id;
exception when check_violation or unique_violation then raise exception 'SCREENING_INVALID_CLIENT' using errcode='22023';
end $$;

create or replace function public.screening_client_invite(p_client uuid,p_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_clients; v_token text := codezero_private.screening_new_token(); v_email text := lower(btrim(p_email));
begin
 select * into c from public.screening_clients where id=p_client;
 if not found or not codezero_private.screening_can(c.organization_id,'clients') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if v_email is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'SCREENING_INVALID_CLIENT' using errcode='22023'; end if;
 insert into public.screening_client_invites(organization_id,client_id,email,token_sha256,expires_at,created_by)
 values(c.organization_id,c.id,v_email,codezero_private.screening_token_hash(v_token),now()+interval '7 days',auth.uid());
 return jsonb_build_object('token',v_token,'expiresInDays',7);
end $$;

create or replace function public.screening_client_invite_accept(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.screening_client_invites; v_email text := lower(coalesce((select auth.jwt())->>'email',''));
begin
 if (select auth.uid()) is null or p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 select * into i from public.screening_client_invites where token_sha256=codezero_private.screening_token_hash(p_token) for update;
 if not found or i.expires_at<=now() or i.accepted_at is not null then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 if i.email<>v_email then raise exception 'SCREENING_INVITE_EMAIL_MISMATCH' using errcode='42501'; end if;
 insert into public.screening_client_users(organization_id,client_id,user_id) values(i.organization_id,i.client_id,auth.uid())
  on conflict(client_id,user_id) do update set active=true;
 update public.screening_client_invites set accepted_at=now(),accepted_by=auth.uid() where id=i.id;
 return jsonb_build_object('clientId',i.client_id);
end $$;

create or replace function public.screening_client_user_set(p_client uuid,p_user uuid,p_active boolean,p_request boolean,p_download boolean,p_billing boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_clients where id=p_client;
 if v_org is null or not codezero_private.screening_can(v_org,'clients') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 update public.screening_client_users set active=coalesce(p_active,active),can_request=coalesce(p_request,can_request),
  can_download=coalesce(p_download,can_download),can_view_billing=coalesce(p_billing,can_view_billing)
 where client_id=p_client and user_id=p_user;
 return found;
end $$;

-- ───────────────────────── Case creation (shared core) ─────────────────────────
create or replace function codezero_private.screening_sensitive(p_check text)
returns boolean language sql immutable set search_path='' as $$
 select p_check in ('criminal_record','judicial_record','police_record','administrative_record')
$$;

create or replace function codezero_private.screening_check_allowed(p_org uuid,p_country text,p_check text)
returns boolean language sql stable security definer set search_path='' as $$
 select case when codezero_private.screening_sensitive(p_check) then exists(
   select 1 from public.screening_jurisdiction_policies p where p.organization_id=p_org and p.country=p_country
    and p.check_type=p_check and p.allowed and p.legal_reviewed_at is not null)
  else not exists(select 1 from public.screening_jurisdiction_policies p where p.organization_id=p_org and p.country=p_country
    and p.check_type=p_check and not p.allowed and p.legal_reviewed_at is not null) end
$$;

create or replace function codezero_private.screening_case_insert(
 p_org uuid,p_client uuid,p_name text,p_email text,p_role text,p_country text,p_checks text[],p_priority text,
 p_due timestamptz,p_external_ref text,p_package uuid,p_actor_kind text,p_justification text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_token text := codezero_private.screening_new_token(); v_email text := lower(btrim(p_email));
 v_country text := upper(coalesce(nullif(p_country,''),'MX')); s public.screening_org_settings; v_check text;
 v_svc public.screening_services; v_client public.screening_clients; v_month int; v_due timestamptz; v_cur text;
begin
 select * into s from public.screening_org_settings where organization_id=p_org;
 if p_name is null or char_length(btrim(p_name)) not between 2 and 160 or p_role is null or char_length(btrim(p_role)) not between 2 and 160
  or v_email is null or char_length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  or p_checks is null or cardinality(p_checks) not between 1 and 20 or v_country !~ '^[A-Z]{2}$'
  or coalesce(p_priority,'normal') not in ('low','normal','high','urgent')
 then raise exception 'SCREENING_INVALID_CANDIDATE' using errcode='22023'; end if;
 if p_client is not null then
  select * into v_client from public.screening_clients where id=p_client and organization_id=p_org and active;
  if not found then raise exception 'SCREENING_INVALID_CLIENT' using errcode='22023'; end if;
 end if;
 -- Contracted limits (organization and client, per calendar month).
 select count(*) into v_month from public.screening_cases c where c.organization_id=p_org and c.created_at>=date_trunc('month',now());
 if s.monthly_case_limit is not null and v_month>=s.monthly_case_limit then raise exception 'SCREENING_LIMIT_REACHED' using errcode='22023'; end if;
 if p_client is not null and v_client.monthly_case_limit is not null and (select count(*) from public.screening_cases c
   where c.client_id=p_client and c.created_at>=date_trunc('month',now()))>=v_client.monthly_case_limit
 then raise exception 'SCREENING_LIMIT_REACHED' using errcode='22023'; end if;
 foreach v_check in array p_checks loop
  if not codezero_private.screening_check_allowed(p_org,v_country,v_check) then
   raise exception 'SCREENING_CHECK_NOT_ALLOWED' using errcode='22023'; end if;
  if codezero_private.screening_sensitive(v_check) and char_length(btrim(coalesce(p_justification,''))) < 20 then
   raise exception 'SCREENING_JUSTIFICATION_REQUIRED' using errcode='22023'; end if;
 end loop;
 v_due := coalesce(p_due, now()+make_interval(days=>coalesce(s.sla_default_days,5)));
 insert into public.screening_cases(organization_id,candidate_name,candidate_email,role_name,created_by,token_sha256,
   consent_link_expires_at,client_id,country,priority,due_at,workflow_status,external_ref,package_id,requested_by_client_user,is_demo)
 values(p_org,btrim(p_name),v_email,btrim(p_role),case when p_actor_kind='reviewer' then auth.uid() end,
   codezero_private.screening_token_hash(v_token),now()+interval '14 days',p_client,v_country,coalesce(p_priority,'normal'),v_due,
   'pending_consent',nullif(btrim(p_external_ref),''),p_package,case when p_actor_kind='client' then auth.uid() end,coalesce(s.is_demo,false))
 returning id into v_id;
 v_cur := coalesce(s.currency,'MXN');
 foreach v_check in array (select array_agg(distinct x) from unnest(p_checks) x) loop
  select * into v_svc from public.screening_services sv where sv.organization_id=p_org and sv.check_type=v_check and sv.active
   and (sv.country=v_country or sv.country is null) order by (sv.country is null) limit 1;
  insert into public.screening_checks(organization_id,case_id,check_type,service_code,due_at,purpose_justification)
  values(p_org,v_id,v_check,v_svc.code,now()+make_interval(days=>coalesce(v_svc.sla_days,s.sla_default_days,5)),
   case when codezero_private.screening_sensitive(v_check) then btrim(p_justification) end);
  -- Idempotent usage record per case/service. Prices are never invented: missing price => pending_pricing.
  if v_svc.code is not null then
   if p_client is not null and v_svc.credit_cost>0 and v_client.credit_balance>=v_svc.credit_cost then
    update public.screening_clients set credit_balance=credit_balance-v_svc.credit_cost where id=p_client returning * into v_client;
    insert into public.screening_usage_ledger(organization_id,client_id,case_id,service_code,kind,credits,amount_cents,provider_cost_cents,currency,status,idempotency_key,created_by)
    values(p_org,p_client,v_id,v_svc.code,'credit_consumption',-v_svc.credit_cost,null,v_svc.provider_cost_cents,v_svc.currency,'manual','case:'||v_id||':'||v_svc.code,auth.uid())
    on conflict(organization_id,idempotency_key) do nothing;
   else
    insert into public.screening_usage_ledger(organization_id,client_id,case_id,service_code,kind,amount_cents,provider_cost_cents,currency,status,idempotency_key,created_by)
    values(p_org,p_client,v_id,v_svc.code,'charge',v_svc.price_cents,v_svc.provider_cost_cents,v_svc.currency,
     case when v_svc.price_cents is null then 'pending_pricing' else 'test' end,'case:'||v_id||':'||v_svc.code,auth.uid())
    on conflict(organization_id,idempotency_key) do nothing;
   end if;
  end if;
 end loop;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,summary)
 values(p_org,v_id,'case_created',auth.uid(),p_actor_kind,array_to_string(p_checks,','));
 if coalesce(s.auto_assign,false) then perform codezero_private.screening_auto_assign_core(v_id); end if;
 return jsonb_build_object('caseId',v_id,'consentToken',v_token,'expiresInDays',14);
end $$;

-- Least-loaded available investigator below their capacity; returns the chosen user or null.
create or replace function codezero_private.screening_auto_assign_core(p_case uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_user uuid;
begin
 select * into c from public.screening_cases where id=p_case for update;
 select o.user_id into v_user from public.screening_operators o
  join public.organization_memberships m on m.organization_id=o.organization_id and m.user_id=o.user_id and m.active
  where o.organization_id=c.organization_id and o.active and o.available and o.role in ('investigator','supervisor')
   and (select count(*) from public.screening_cases x where x.organization_id=o.organization_id and x.assigned_to=o.user_id
        and x.workflow_status not in ('completed','inconclusive','cancelled','archived')) < o.max_open_cases
  order by (select count(*) from public.screening_cases x where x.organization_id=o.organization_id and x.assigned_to=o.user_id
        and x.workflow_status not in ('completed','inconclusive','cancelled','archived')), o.created_at
  limit 1;
 if v_user is not null then
  update public.screening_cases set assigned_to=v_user,updated_at=now() where id=p_case;
  insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,summary)
  values(c.organization_id,p_case,'case_assigned',auth.uid(),'system','auto');
 end if;
 return v_user;
end $$;

create or replace function public.screening_case_create_v2(p_org uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_checks text[]; v_pkg public.screening_packages;
begin
 if not codezero_private.screening_can(p_org,'case.write') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p is null or jsonb_typeof(p)<>'object' then raise exception 'SCREENING_INVALID_CANDIDATE' using errcode='22023'; end if;
 if nullif(p->>'package_id','') is not null then
  select * into v_pkg from public.screening_packages where id=(p->>'package_id')::uuid and organization_id=p_org and active;
  if not found then raise exception 'SCREENING_INVALID_PACKAGE' using errcode='22023'; end if;
  select array_agg(distinct s.check_type) into v_checks from public.screening_services s where s.organization_id=p_org and s.code=any(v_pkg.service_codes);
 else
  select array_agg(distinct x) into v_checks from jsonb_array_elements_text(coalesce(p->'checks','[]'::jsonb)) x;
 end if;
 return codezero_private.screening_case_insert(p_org,nullif(p->>'client_id','')::uuid,p->>'name',p->>'email',p->>'role',
  p->>'country',v_checks,coalesce(p->>'priority','normal'),nullif(p->>'due_at','')::timestamptz,p->>'external_ref',v_pkg.id,'reviewer',p->>'justification');
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
 raise exception 'SCREENING_INVALID_CANDIDATE' using errcode='22023';
end $$;

-- Bulk import: rows already validated server-side; duplicates (open case with same email) are skipped.
create or replace function public.screening_case_bulk_create(p_org uuid,p_rows jsonb,p_checks text[],p_client uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; v_out jsonb := '[]'::jsonb; v_res jsonb; v_email text;
begin
 if not codezero_private.screening_can(p_org,'case.write') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'SCREENING_INVALID_IMPORT' using errcode='22023'; end if;
 for r in select * from jsonb_array_elements(p_rows) loop
  v_email := lower(btrim(r->>'email'));
  if exists(select 1 from public.screening_cases c where c.organization_id=p_org and c.candidate_email=v_email
     and c.workflow_status not in ('completed','inconclusive','cancelled','archived')) then
   v_out := v_out || jsonb_build_object('email',v_email,'status','duplicate');
   continue;
  end if;
  begin
   v_res := codezero_private.screening_case_insert(p_org,p_client,r->>'name',v_email,r->>'role',r->>'country',p_checks,
     coalesce(nullif(r->>'priority',''),'normal'),null,r->>'external_ref',null,'reviewer',null);
   v_out := v_out || jsonb_build_object('email',v_email,'status','created','caseId',v_res->>'caseId','consentToken',v_res->>'consentToken');
  exception when others then
   v_out := v_out || jsonb_build_object('email',v_email,'status','error','error',case when sqlerrm like 'SCREENING_%' then sqlerrm else 'SCREENING_INVALID_CANDIDATE' end);
  end;
 end loop;
 return v_out;
end $$;

-- Controlled update of the case header (no candidate identity rewrite after consent).
create or replace function public.screening_case_update(p_case uuid,p jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'case.write') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.redacted_at is not null then raise exception 'SCREENING_CASE_CLOSED' using errcode='22023'; end if;
 update public.screening_cases set
  priority=coalesce(p->>'priority',priority),
  due_at=coalesce(nullif(p->>'due_at','')::timestamptz,due_at),
  external_ref=case when p ? 'external_ref' then nullif(btrim(p->>'external_ref'),'') else external_ref end,
  role_name=case when consent_state='pending' and nullif(btrim(p->>'role'),'') is not null then btrim(p->>'role') else role_name end,
  client_visible=coalesce((p->>'client_visible')::boolean,client_visible),
  updated_at=now()
 where id=p_case;
 perform codezero_private.screening_audit(c.organization_id,p_case,'case_updated','reviewer',null,
  (select string_agg(k,',') from jsonb_object_keys(p) k));
 return true;
exception when check_violation or invalid_text_representation or invalid_datetime_format then
 raise exception 'SCREENING_INVALID_CASE' using errcode='22023';
end $$;

create or replace function public.screening_case_assign(p_case uuid,p_user uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'assign') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_user is not null and not exists(select 1 from public.screening_operators o where o.organization_id=c.organization_id and o.user_id=p_user and o.active)
  and not exists(select 1 from public.organization_memberships m where m.organization_id=c.organization_id and m.user_id=p_user and m.active and m.role in ('owner','admin'))
 then raise exception 'SCREENING_INVALID_OPERATOR' using errcode='22023'; end if;
 update public.screening_cases set assigned_to=p_user,updated_at=now() where id=p_case;
 perform codezero_private.screening_audit(c.organization_id,p_case,'case_assigned','reviewer',null,coalesce(p_user::text,'unassigned'));
 return true;
end $$;

create or replace function public.screening_case_auto_assign(p_case uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_can(v_org,'assign') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 return codezero_private.screening_auto_assign_core(p_case);
end $$;

create or replace function public.screening_case_set_workflow(p_case uuid,p_status text,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'case.write') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 -- Terminal transitions go through finalize/QA (completed) or the explicit branches below.
 if p_status not in ('pending_documents','started','in_progress','pending_external','needs_clarification','inconclusive','cancelled','archived')
 then raise exception 'SCREENING_INVALID_TRANSITION' using errcode='22023'; end if;
 if c.workflow_status in ('archived') or (c.workflow_status in ('completed','inconclusive','cancelled') and p_status<>'archived')
 then raise exception 'SCREENING_INVALID_TRANSITION' using errcode='22023'; end if;
 if p_status='archived' and c.workflow_status not in ('completed','inconclusive','cancelled') then raise exception 'SCREENING_INVALID_TRANSITION' using errcode='22023'; end if;
 if p_status in ('pending_documents','started','in_progress','pending_external','needs_clarification','inconclusive') and c.consent_state<>'granted'
 then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 if p_status in ('inconclusive','cancelled') and (char_length(btrim(coalesce(p_note,'')))<10 or not codezero_private.screening_can(c.organization_id,'assign'))
 then raise exception 'SCREENING_NOTE_REQUIRED' using errcode='22023'; end if;
 update public.screening_cases set workflow_status=p_status,
  status=case when p_status='cancelled' then 'cancelled' when p_status='inconclusive' then 'reviewed'
   when p_status='needs_clarification' then 'needs_clarification'
   when p_status in ('pending_documents','started','in_progress','pending_external') and status='needs_clarification' then 'in_review' else status end,
  reviewed_at=case when p_status='inconclusive' then now() else reviewed_at end,updated_at=now()
 where id=p_case;
 perform codezero_private.screening_audit(c.organization_id,p_case,'workflow_changed','reviewer',null,p_status||coalesce(': '||left(p_note,300),''));
 return true;
end $$;

-- ───────────────────────── Checks ─────────────────────────
create or replace function public.screening_check_add(p_case uuid,p_check text,p_justification text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_svc public.screening_services;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'case.write') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.workflow_status in ('completed','inconclusive','cancelled','archived') then raise exception 'SCREENING_CASE_CLOSED' using errcode='22023'; end if;
 if not codezero_private.screening_check_allowed(c.organization_id,c.country,p_check) then raise exception 'SCREENING_CHECK_NOT_ALLOWED' using errcode='22023'; end if;
 if codezero_private.screening_sensitive(p_check) and char_length(btrim(coalesce(p_justification,'')))<20 then raise exception 'SCREENING_JUSTIFICATION_REQUIRED' using errcode='22023'; end if;
 select * into v_svc from public.screening_services sv where sv.organization_id=c.organization_id and sv.check_type=p_check and sv.active
  and (sv.country=c.country or sv.country is null) order by (sv.country is null) limit 1;
 insert into public.screening_checks(organization_id,case_id,check_type,service_code,due_at,purpose_justification)
 values(c.organization_id,p_case,p_check,v_svc.code,c.due_at,case when codezero_private.screening_sensitive(p_check) then btrim(p_justification) end);
 if v_svc.code is not null then
  insert into public.screening_usage_ledger(organization_id,client_id,case_id,service_code,kind,amount_cents,provider_cost_cents,currency,status,idempotency_key,created_by)
  values(c.organization_id,c.client_id,p_case,v_svc.code,'charge',v_svc.price_cents,v_svc.provider_cost_cents,v_svc.currency,
   case when v_svc.price_cents is null then 'pending_pricing' else 'test' end,'case:'||p_case||':'||v_svc.code,auth.uid())
  on conflict(organization_id,idempotency_key) do nothing;
 end if;
 perform codezero_private.screening_audit(c.organization_id,p_case,'check_added','reviewer',p_check,null);
 return true;
exception when unique_violation then raise exception 'SCREENING_CHECK_EXISTS' using errcode='22023';
 when check_violation then raise exception 'SCREENING_UNKNOWN_CHECK' using errcode='22023';
end $$;

create or replace function public.screening_check_record(p_case uuid,p_type text,p jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; k public.screening_checks; v_state text := p->>'state'; v_source text := nullif(p->>'source','');
 v_summary text := nullif(btrim(p->>'summary'),'');
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'check.update') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state<>'granted' or c.workflow_status in ('completed','inconclusive','cancelled','archived','quality_review')
 then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 select * into k from public.screening_checks where case_id=p_case and check_type=p_type for update;
 if not found then raise exception 'SCREENING_UNKNOWN_CHECK' using errcode='22023'; end if;
 if v_state not in ('not_started','awaiting_candidate','in_review','pending_external','verified','declared_only','discrepant','inconclusive','disputed','not_applicable')
  or char_length(coalesce(v_summary,''))>400
  or (v_state in ('verified','discrepant') and (v_source is null or char_length(coalesce(v_summary,''))<10))
  or (v_state='discrepant' and char_length(btrim(coalesce(p->>'discrepancy','')))<10)
 then raise exception 'SCREENING_INVALID_CHECK' using errcode='22023'; end if;
 update public.screening_checks set state=v_state,evidence_source=v_source,evidence_summary=v_summary,
  source_name=nullif(btrim(p->>'source_name'),''),source_consulted_at=nullif(p->>'consulted_at','')::timestamptz,
  valid_until=nullif(p->>'valid_until','')::date,discrepancy_note=nullif(btrim(p->>'discrepancy'),''),
  checked_by=auth.uid(),checked_at=now()
 where id=k.id;
 update public.screening_cases set status=case when v_state='disputed' then 'needs_clarification' else 'in_review' end,
  workflow_status=case when v_state='disputed' then 'needs_clarification' when v_state='pending_external' then 'pending_external'
   when workflow_status in ('pending_documents','started','needs_clarification','pending_external') then 'in_progress' else workflow_status end,
  updated_at=now() where id=p_case;
 perform codezero_private.screening_audit(c.organization_id,p_case,'check_updated','reviewer',p_type,v_state);
 return true;
exception when check_violation or invalid_text_representation or invalid_datetime_format then
 raise exception 'SCREENING_INVALID_CHECK' using errcode='22023';
end $$;

create or replace function public.screening_check_assign(p_case uuid,p_type text,p_user uuid,p_due timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_can(v_org,'assign') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 update public.screening_checks set assigned_to=p_user,due_at=coalesce(p_due,due_at) where case_id=p_case and check_type=p_type;
 if not found then raise exception 'SCREENING_UNKNOWN_CHECK' using errcode='22023'; end if;
 perform codezero_private.screening_audit(v_org,p_case,'check_assigned','reviewer',p_type,coalesce(p_user::text,'unassigned'));
 return true;
exception when foreign_key_violation then raise exception 'SCREENING_INVALID_OPERATOR' using errcode='22023';
end $$;

-- Previous admin-only RPCs now honor module roles too (owner/admin keep working exactly as before).
create or replace function public.screening_check_update(
 p_case uuid,p_type text,p_state text,p_source text default null,p_summary text default null
) returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not (codezero_private.screening_is_admin(v_org) or codezero_private.screening_can(v_org,'check.update'))
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_state not in ('not_started','awaiting_candidate','in_review','verified','inconclusive','disputed','not_applicable')
  or (p_source is not null and p_source not in ('candidate_document','official_portal','reference_contact','professional_record','interview','other'))
  or char_length(coalesce(p_summary,''))>400
  or (p_state='verified' and (p_source is null or char_length(btrim(coalesce(p_summary,'')))<10))
 then raise exception 'SCREENING_INVALID_CHECK' using errcode='22023'; end if;
 return public.screening_check_record(p_case,p_type,jsonb_build_object('state',p_state,'source',p_source,'summary',p_summary));
end $$;

-- Final states allowed to close a case. Identity, when requested, must be verified.
create or replace function codezero_private.screening_checks_resolved(p_case uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.screening_checks where case_id=p_case
   and state in ('not_started','awaiting_candidate','in_review','pending_external','disputed'))
  and not exists(select 1 from public.screening_checks where case_id=p_case and check_type='identity' and state<>'verified')
$$;

create or replace function public.screening_case_submit_qa(p_case uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'check.update') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state<>'granted' or c.status not in ('in_review','needs_clarification') then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 if not codezero_private.screening_checks_resolved(p_case) then raise exception 'SCREENING_CHECKS_UNRESOLVED' using errcode='22023'; end if;
 update public.screening_cases set workflow_status='quality_review',updated_at=now() where id=p_case;
 perform codezero_private.screening_audit(c.organization_id,p_case,'qa_requested','reviewer',null,null);
 return true;
end $$;

create or replace function public.screening_case_qa_decide(p_case uuid,p_approve boolean,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'qa') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.workflow_status<>'quality_review' then raise exception 'SCREENING_INVALID_TRANSITION' using errcode='22023'; end if;
 -- Four-eyes: the assigned investigator cannot approve their own case.
 if p_approve and c.assigned_to=(select auth.uid()) and exists(select 1 from public.screening_operators o
   where o.organization_id=c.organization_id and o.active and o.role in ('qa_reviewer','supervisor') and o.user_id<>(select auth.uid()))
 then raise exception 'SCREENING_FOUR_EYES' using errcode='42501'; end if;
 if not p_approve and char_length(btrim(coalesce(p_note,'')))<10 then raise exception 'SCREENING_NOTE_REQUIRED' using errcode='22023'; end if;
 if p_approve then
  if not codezero_private.screening_checks_resolved(p_case) then raise exception 'SCREENING_CHECKS_UNRESOLVED' using errcode='22023'; end if;
  update public.screening_cases set status='reviewed',workflow_status='completed',reviewed_at=now(),
   qa_reviewed_by=auth.uid(),qa_reviewed_at=now(),updated_at=now() where id=p_case;
  perform codezero_private.screening_audit(c.organization_id,p_case,'review_finalized','reviewer',null,'qa_approved');
 else
  update public.screening_cases set workflow_status='in_progress',updated_at=now() where id=p_case;
  perform codezero_private.screening_audit(c.organization_id,p_case,'qa_returned','reviewer',null,left(p_note,300));
 end if;
 return true;
end $$;

create or replace function public.screening_case_finalize(p_case uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_qa boolean;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not (codezero_private.screening_is_admin(c.organization_id) or codezero_private.screening_can(c.organization_id,'qa'))
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state<>'granted' or c.status not in ('in_review','needs_clarification') then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 if not codezero_private.screening_checks_resolved(p_case) then raise exception 'SCREENING_CHECKS_UNRESOLVED' using errcode='22023'; end if;
 select require_qa into v_qa from public.screening_org_settings where organization_id=c.organization_id;
 -- Organizations that configured mandatory QA close through screening_case_qa_decide.
 if coalesce(v_qa,false) then raise exception 'SCREENING_QA_REQUIRED' using errcode='22023'; end if;
 update public.screening_cases set status='reviewed',workflow_status='completed',reviewed_at=now(),updated_at=now() where id=p_case;
 perform codezero_private.screening_audit(c.organization_id,p_case,'review_finalized','reviewer',null,null);
 return true;
end $$;

-- ───────────────────────── Dossier: declarations, comments, clarifications ─────────────────────────
create or replace function codezero_private.screening_declaration_valid(p_kind text,p jsonb)
returns boolean language sql immutable set search_path='' as $$
 select p is not null and jsonb_typeof(p)='object' and pg_column_size(p)<=4096
  and not exists(select 1 from jsonb_each(p) e where jsonb_typeof(e.value) not in ('string','boolean','number','null')
      or char_length(e.value::text)>600)
  and (select bool_and(k = any(case p_kind
    when 'identity' then array['document_type','document_country','document_number_masked','document_hash','nationality','full_name','birth_date','expires_on']
    when 'employment' then array['company','position','start_date','end_date','responsibilities','city','country','is_current']
    when 'education' then array['institution','degree','field','start_date','end_date','graduated','credential_id','country']
    when 'reference' then array['name','company','relationship','email','phone','position']
    when 'certification' then array['name','issuer','issued_on','expires_on','credential_id']
    when 'professional_license' then array['name','issuer','number_masked','issued_on','expires_on','country']
    else array['title','detail'] end)) from jsonb_object_keys(p) k)
$$;

create or replace function public.screening_declaration_save(p_case uuid,p_id uuid,p_kind text,p jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_id uuid;
begin
 select * into c from public.screening_cases where id=p_case;
 if not found or not codezero_private.screening_can(c.organization_id,'case.write') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.redacted_at is not null or c.workflow_status in ('completed','inconclusive','cancelled','archived') then raise exception 'SCREENING_CASE_CLOSED' using errcode='22023'; end if;
 if not coalesce(codezero_private.screening_declaration_valid(p_kind,p),false) then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 if p_id is null then
  insert into public.screening_declarations(organization_id,case_id,kind,data,source) values(c.organization_id,p_case,p_kind,p,'operator') returning id into v_id;
 else
  update public.screening_declarations set data=p,version=version+1,updated_at=now() where id=p_id and case_id=p_case returning id into v_id;
  if v_id is null then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 end if;
 perform codezero_private.screening_audit(c.organization_id,p_case,'declaration_saved','reviewer',null,p_kind);
 return v_id;
end $$;

create or replace function public.screening_declaration_status(p_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare d public.screening_declarations;
begin
 select * into d from public.screening_declarations where id=p_id;
 if not found or not codezero_private.screening_can(d.organization_id,'check.update') or not codezero_private.screening_case_visible(d.organization_id,d.case_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_status not in ('declared','verified','discrepant','withdrawn') then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 update public.screening_declarations set status=p_status,updated_at=now() where id=p_id;
 perform codezero_private.screening_audit(d.organization_id,d.case_id,'declaration_status','reviewer',null,d.kind||':'||p_status);
 return true;
end $$;

create or replace function public.screening_comment_add(p_case uuid,p_body text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_case_visible(v_org,p_case) then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_comments(organization_id,case_id,author_id,body) values(v_org,p_case,auth.uid(),btrim(p_body));
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_COMMENT' using errcode='22023';
end $$;

create or replace function public.screening_clarification_request(p_case uuid,p_check text,p_to text,p_question text,p_due timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_id uuid;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'check.update') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_to not in ('candidate','client') or (p_to='client' and c.client_id is null) then raise exception 'SCREENING_INVALID_CLARIFICATION' using errcode='22023'; end if;
 insert into public.screening_clarifications(organization_id,case_id,check_type,requested_by_kind,addressed_to,question,due_at)
 values(c.organization_id,p_case,nullif(p_check,''),'reviewer',p_to,btrim(p_question),coalesce(p_due,now()+interval '5 days')) returning id into v_id;
 if c.consent_state='granted' and c.status='in_review' then
  update public.screening_cases set status='needs_clarification',updated_at=now() where id=p_case;
 end if;
 perform codezero_private.screening_audit(c.organization_id,p_case,'clarification_requested','reviewer',nullif(p_check,''),p_to);
 return v_id;
exception when check_violation then raise exception 'SCREENING_INVALID_CLARIFICATION' using errcode='22023';
end $$;

create or replace function public.screening_clarification_close(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare q public.screening_clarifications;
begin
 select * into q from public.screening_clarifications where id=p_id for update;
 if not found or not codezero_private.screening_can(q.organization_id,'check.update') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 update public.screening_clarifications set status='closed' where id=p_id;
 if not exists(select 1 from public.screening_clarifications where case_id=q.case_id and status='open') then
  update public.screening_cases set status='in_review',workflow_status=case when workflow_status='needs_clarification' then 'in_progress' else workflow_status end,
   updated_at=now() where id=q.case_id and status='needs_clarification' and consent_state='granted';
 end if;
 perform codezero_private.screening_audit(q.organization_id,q.case_id,'clarification_closed','reviewer',q.check_type,null);
 return true;
end $$;

create or replace function public.screening_privacy_resolve(p_id uuid,p_status text,p_resolution text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.screening_privacy_requests;
begin
 select * into r from public.screening_privacy_requests where id=p_id for update;
 if not found or not codezero_private.screening_can(r.organization_id,'assign') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_status not in ('in_progress','resolved','rejected') or (p_status<>'in_progress' and char_length(btrim(coalesce(p_resolution,'')))<10)
 then raise exception 'SCREENING_NOTE_REQUIRED' using errcode='22023'; end if;
 update public.screening_privacy_requests set status=p_status,resolution=nullif(btrim(p_resolution),''),
  resolved_at=case when p_status in ('resolved','rejected') then now() end where id=p_id;
 perform codezero_private.screening_audit(r.organization_id,r.case_id,'privacy_request_'||p_status,'reviewer',null,r.kind);
 return true;
end $$;

-- ───────────────────────── References ─────────────────────────
create or replace function public.screening_reference_create(p_case uuid,p_declaration uuid,p_name text,p_email text,p_phone text,p_company text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_token text := codezero_private.screening_new_token(); v_id uuid; v_email text := nullif(lower(btrim(p_email)),'');
begin
 select * into c from public.screening_cases where id=p_case;
 if not found or not codezero_private.screening_can(c.organization_id,'reference.manage') or not codezero_private.screening_case_visible(c.organization_id,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state<>'granted' or c.workflow_status in ('completed','inconclusive','cancelled','archived') then raise exception 'SCREENING_CONSENT_REQUIRED' using errcode='42501'; end if;
 if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023'; end if;
 if p_declaration is not null and not exists(select 1 from public.screening_declarations d where d.id=p_declaration and d.case_id=p_case) then
  raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023'; end if;
 insert into public.screening_reference_requests(organization_id,case_id,declaration_id,referee_name,referee_email,referee_phone,company,token_sha256,expires_at)
 values(c.organization_id,p_case,p_declaration,btrim(p_name),v_email,nullif(btrim(p_phone),''),btrim(p_company),codezero_private.screening_token_hash(v_token),now()+interval '10 days')
 returning id into v_id;
 if not exists(select 1 from public.screening_checks where case_id=p_case and check_type='references') then
  insert into public.screening_checks(organization_id,case_id,check_type,due_at) values(c.organization_id,p_case,'references',c.due_at);
 end if;
 perform codezero_private.screening_audit(c.organization_id,p_case,'reference_created','reviewer','references',null);
 return jsonb_build_object('referenceId',v_id,'token',v_token,'expiresInDays',10);
exception when check_violation then raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023';
end $$;

create or replace function public.screening_reference_mark_sent(p_ref uuid,p_reminder boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.screening_reference_requests;
begin
 select * into r from public.screening_reference_requests where id=p_ref for update;
 if not found or not codezero_private.screening_can(r.organization_id,'reference.manage') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if r.status not in ('draft','sent') or r.expires_at<=now() then raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023'; end if;
 update public.screening_reference_requests set status='sent',last_sent_at=now(),
  reminders_sent=reminders_sent+case when coalesce(p_reminder,false) then 1 else 0 end where id=p_ref;
 perform codezero_private.screening_audit(r.organization_id,r.case_id,case when p_reminder then 'reference_reminder' else 'reference_sent' end,'reviewer','references',null);
 return true;
end $$;

create or replace function public.screening_reference_preview(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.screening_reference_requests; c public.screening_cases; d jsonb; v_brand text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
 select * into r from public.screening_reference_requests where token_sha256=codezero_private.screening_token_hash(p_token);
 if not found or r.expires_at<=now() or r.status not in ('draft','sent','responded') then return null; end if;
 select * into c from public.screening_cases where id=r.case_id;
 if c.consent_state<>'granted' or c.redacted_at is not null then return null; end if;
 select data into d from public.screening_declarations where id=r.declaration_id;
 select coalesce(s.brand_name,o.name) into v_brand from public.organizations o left join public.screening_org_settings s on s.organization_id=o.id where o.id=c.organization_id;
 return jsonb_build_object('organization',v_brand,'candidate',c.candidate_name,'company',r.company,'refereeName',r.referee_name,
  'declaredPosition',d->>'position','declaredStart',d->>'start_date','declaredEnd',d->>'end_date',
  'declaredResponsibilities',d->>'responsibilities','alreadyResponded',r.status in ('responded','verified'),'expiresAt',r.expires_at);
end $$;

create or replace function public.screening_reference_submit(p_token text,p jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.screening_reference_requests; c public.screening_cases;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 select * into r from public.screening_reference_requests where token_sha256=codezero_private.screening_token_hash(p_token) for update;
 if not found or r.expires_at<=now() or r.status not in ('draft','sent') then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 select * into c from public.screening_cases where id=r.case_id;
 if c.consent_state<>'granted' or c.redacted_at is not null then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 -- Only factual, job-related fields. No subjective ratings or protected characteristics are collected.
 if p is null or jsonb_typeof(p)<>'object' or pg_column_size(p)>4096
  or exists(select 1 from jsonb_object_keys(p) k where k not in ('worked_together','position_confirmed','position_actual','start_date','end_date',
     'dates_confirmed','responsibilities_confirmed','responsibilities_notes','referee_role','comments','declined'))
  or coalesce(p->>'position_confirmed','') not in ('','yes','no','partially')
  or coalesce(p->>'dates_confirmed','') not in ('','yes','no','partially')
  or coalesce(p->>'responsibilities_confirmed','') not in ('','yes','no','partially')
  or exists(select 1 from jsonb_each_text(p) e where char_length(e.value)>600)
 then raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023'; end if;
 update public.screening_reference_requests set response=p,responded_at=now(),status='responded' where id=r.id;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind,check_type)
 values(r.organization_id,r.case_id,'reference_responded','referee','references');
 return true;
end $$;

create or replace function public.screening_reference_verify(p_ref uuid,p_verified boolean,p_discrepancy text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.screening_reference_requests;
begin
 select * into r from public.screening_reference_requests where id=p_ref for update;
 if not found or not codezero_private.screening_can(r.organization_id,'reference.manage') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if not p_verified and char_length(btrim(coalesce(p_discrepancy,'')))<10 then raise exception 'SCREENING_NOTE_REQUIRED' using errcode='22023'; end if;
 update public.screening_reference_requests set status=case when p_verified then 'verified' else status end,
  discrepancy_note=nullif(btrim(p_discrepancy),''),verified_by=auth.uid(),verified_at=now() where id=p_ref;
 perform codezero_private.screening_audit(r.organization_id,r.case_id,case when p_verified then 'reference_verified' else 'reference_discrepancy' end,'reviewer','references',null);
 return true;
end $$;

create or replace function public.screening_contact_attempt_add(p_case uuid,p_ref uuid,p_channel text,p_outcome text,p_notes text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_can(v_org,'reference.manage') or not codezero_private.screening_case_visible(v_org,p_case)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_ref is not null and not exists(select 1 from public.screening_reference_requests where id=p_ref and case_id=p_case) then raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023'; end if;
 insert into public.screening_contact_attempts(organization_id,case_id,reference_id,channel,outcome,notes,attempted_by)
 values(v_org,p_case,p_ref,p_channel,p_outcome,nullif(btrim(p_notes),''),auth.uid());
 perform codezero_private.screening_audit(v_org,p_case,'contact_attempt','reviewer','references',p_channel||':'||p_outcome);
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_REFERENCE' using errcode='22023';
end $$;

-- Service role (cron): expire stale links and return reminders due (max 2 reminders, every 3 days).
create or replace function public.screening_reference_reminders_due(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
 update public.screening_reference_requests set status='expired' where status in ('draft','sent') and expires_at<=now();
 select coalesce(jsonb_agg(jsonb_build_object('referenceId',r.id,'organizationId',r.organization_id,'caseId',r.case_id,'email',r.referee_email)),'[]'::jsonb) into v
 from (select * from public.screening_reference_requests where status='sent' and referee_email is not null and reminders_sent<2
   and last_sent_at<=now()-interval '3 days' order by last_sent_at limit least(greatest(p_limit,1),200)) r;
 return v;
end $$;

create or replace function public.screening_reference_reminder_logged(p_ref uuid)
returns boolean language sql security definer set search_path='' as $$
 update public.screening_reference_requests set reminders_sent=reminders_sent+1,last_sent_at=now() where id=p_ref and status='sent' returning true
$$;

-- ───────────────────────── Documents review ─────────────────────────
create or replace function public.screening_document_review(p_file uuid,p_status text,p_note text,p_doc_type text,p_expires date,p_fields jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare f public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file for update;
 if not found or not codezero_private.screening_can(f.organization_id,'document.review') or not codezero_private.screening_case_visible(f.organization_id,f.case_id)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if f.redacted_at is not null or not f.stored then raise exception 'SCREENING_EVIDENCE_UNAVAILABLE' using errcode='22023'; end if;
 if p_status not in ('pending','accepted','rejected','correction_requested') or (p_status in ('rejected','correction_requested') and char_length(btrim(coalesce(p_note,'')))<5)
 then raise exception 'SCREENING_NOTE_REQUIRED' using errcode='22023'; end if;
 update public.screening_evidence_files set review_status=p_status,review_note=nullif(btrim(p_note),''),doc_type=coalesce(nullif(p_doc_type,''),doc_type),
  expires_on=coalesce(p_expires,expires_on),extracted_fields=coalesce(p_fields,extracted_fields),reviewed_by=auth.uid(),reviewed_at=now() where id=p_file;
 if p_status='correction_requested' then
  insert into public.screening_clarifications(organization_id,case_id,check_type,requested_by_kind,addressed_to,question)
  values(f.organization_id,f.case_id,f.check_type,'reviewer','candidate','Corrección de documento: '||btrim(p_note));
 end if;
 perform codezero_private.screening_audit(f.organization_id,f.case_id,'document_reviewed','reviewer',f.check_type,p_status);
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_EVIDENCE' using errcode='22023';
end $$;

-- Record content hash + signature check of an operator upload (server computes both from the bytes).
create or replace function public.screening_evidence_fingerprint(p_file uuid,p_sha text,p_signature_ok boolean,p_doc_type text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.screening_evidence_files; v_dup uuid; v_prev public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file for update;
 if not found or not (codezero_private.screening_is_admin(f.organization_id) or codezero_private.screening_can(f.organization_id,'document.review'))
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 select id into v_dup from public.screening_evidence_files where case_id=f.case_id and sha256=p_sha and id<>p_file and redacted_at is null limit 1;
 select * into v_prev from public.screening_evidence_files where case_id=f.case_id and check_type=f.check_type and id<>p_file
  and coalesce(doc_type,'')=coalesce(nullif(p_doc_type,''),'') and redacted_at is null order by version desc, created_at desc limit 1;
 update public.screening_evidence_files set sha256=p_sha,signature_ok=p_signature_ok,doc_type=nullif(p_doc_type,''),
  version=coalesce(v_prev.version,0)+1,supersedes=v_prev.id where id=p_file;
 return jsonb_build_object('duplicateOf',v_dup,'version',coalesce(v_prev.version,0)+1);
exception when check_violation then raise exception 'SCREENING_INVALID_EVIDENCE' using errcode='22023';
end $$;

-- ───────────────────────── Candidate portal (bearer token, no account, no seat) ─────────────────────────
create or replace function codezero_private.screening_case_by_token(p_token text)
returns public.screening_cases language plpgsql stable security definer set search_path='' as $$
declare c public.screening_cases;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
 select * into c from public.screening_cases where token_sha256=codezero_private.screening_token_hash(p_token);
 return c;
end $$;

create or replace function public.screening_candidate_portal(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token); v_brand jsonb;
begin
 if c.id is null or c.redacted_at is not null or c.consent_state<>'granted' then return null; end if;
 select jsonb_build_object('name',coalesce(s.brand_name,o.name),'color',s.brand_primary_color) into v_brand
  from public.organizations o left join public.screening_org_settings s on s.organization_id=o.id where o.id=c.organization_id;
 return jsonb_build_object(
  'brand',v_brand,'role',c.role_name,'workflowStatus',c.workflow_status,'country',c.country,
  'canEdit',c.portal_expires_at>now() and c.workflow_status not in ('quality_review','completed','inconclusive','cancelled','archived'),
  'checks',(select coalesce(jsonb_agg(jsonb_build_object('type',k.check_type,'state',k.state) order by k.created_at),'[]') from public.screening_checks k where k.case_id=c.id),
  'declarations',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'kind',d.kind,'data',d.data,'status',d.status,'source',d.source) order by d.created_at),'[]')
     from public.screening_declarations d where d.case_id=c.id and d.status<>'withdrawn'),
  'clarifications',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'question',q.question,'response',q.response,'status',q.status,'kind',q.kind,'createdAt',q.created_at) order by q.created_at desc),'[]')
     from public.screening_clarifications q where q.case_id=c.id and (q.addressed_to='candidate' or q.requested_by_kind='candidate')),
  'files',(select coalesce(jsonb_agg(jsonb_build_object('name',f.file_name,'checkType',f.check_type,'review',f.review_status,'note',f.review_note,'createdAt',f.created_at) order by f.created_at),'[]')
     from public.screening_evidence_files f where f.case_id=c.id and f.stored and f.redacted_at is null and f.uploaded_by_kind='candidate'),
  'privacyRequests',(select coalesce(jsonb_agg(jsonb_build_object('kind',r.kind,'status',r.status,'resolution',r.resolution,'createdAt',r.created_at) order by r.created_at desc),'[]')
     from public.screening_privacy_requests r where r.case_id=c.id));
end $$;

create or replace function codezero_private.screening_candidate_editable(c public.screening_cases)
returns void language plpgsql stable set search_path='' as $$
begin
 if c.id is null or c.redacted_at is not null or c.consent_state<>'granted' or coalesce(c.portal_expires_at,now())<=now()
  or c.workflow_status in ('quality_review','completed','inconclusive','cancelled','archived')
 then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
end $$;

create or replace function public.screening_candidate_declaration(p_token text,p_id uuid,p_kind text,p jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token); v_id uuid;
begin
 perform codezero_private.screening_candidate_editable(c);
 if p_kind='identity' then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 if not coalesce(codezero_private.screening_declaration_valid(p_kind,p),false) then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 if (select count(*) from public.screening_declarations where case_id=c.id)>=40 then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 if p_id is null then
  insert into public.screening_declarations(organization_id,case_id,kind,data,source) values(c.organization_id,c.id,p_kind,p,'candidate') returning id into v_id;
 else
  -- Corrections create a new version; verified items can only be rectified through a request.
  update public.screening_declarations set data=p,version=version+1,updated_at=now(),status='declared'
   where id=p_id and case_id=c.id and source='candidate' and status in ('declared','discrepant') returning id into v_id;
  if v_id is null then raise exception 'SCREENING_INVALID_DECLARATION' using errcode='22023'; end if;
 end if;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind,summary) values(c.organization_id,c.id,'declaration_saved','candidate',p_kind);
 return v_id;
end $$;

create or replace function public.screening_candidate_withdraw_declaration(p_token text,p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token);
begin
 perform codezero_private.screening_candidate_editable(c);
 update public.screening_declarations set status='withdrawn',updated_at=now() where id=p_id and case_id=c.id and source='candidate' and status='declared';
 return found;
end $$;

create or replace function public.screening_candidate_clarification(p_token text,p_id uuid,p_text text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token);
begin
 -- Clarifications and rectification requests stay available while consent is granted (even after edits close).
 if c.id is null or c.redacted_at is not null or c.consent_state<>'granted' or c.workflow_status in ('cancelled','archived')
 then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_text,''))) not between 5 and 1200 then raise exception 'SCREENING_INVALID_CLARIFICATION' using errcode='22023'; end if;
 if p_id is null then
  if (select count(*) from public.screening_clarifications where case_id=c.id and requested_by_kind='candidate')>=20 then
   raise exception 'SCREENING_INVALID_CLARIFICATION' using errcode='22023'; end if;
  insert into public.screening_clarifications(organization_id,case_id,requested_by_kind,addressed_to,kind,question)
  values(c.organization_id,c.id,'candidate','operator','rectification',btrim(p_text));
  insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind) values(c.organization_id,c.id,'rectification_requested','candidate');
 else
  update public.screening_clarifications set response=btrim(p_text),status='answered',answered_at=now()
   where id=p_id and case_id=c.id and addressed_to='candidate' and status='open';
  if not found then raise exception 'SCREENING_INVALID_CLARIFICATION' using errcode='22023'; end if;
  insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind) values(c.organization_id,c.id,'clarification_answered','candidate');
 end if;
 return true;
end $$;

create or replace function public.screening_candidate_privacy_request(p_token text,p_kind text,p_detail text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token);
begin
 if c.id is null or c.redacted_at is not null then raise exception 'SCREENING_LINK_EXPIRED' using errcode='42501'; end if;
 if (select count(*) from public.screening_privacy_requests where case_id=c.id and status='open')>=5 then raise exception 'SCREENING_TOO_MANY_REQUESTS' using errcode='22023'; end if;
 insert into public.screening_privacy_requests(organization_id,case_id,kind,detail) values(c.organization_id,c.id,p_kind,nullif(btrim(p_detail),''));
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind,summary) values(c.organization_id,c.id,'privacy_request','candidate',p_kind);
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_REQUEST' using errcode='22023';
end $$;

create or replace function public.screening_candidate_evidence_register(p_token text,p_check text,p_file_name text,p_mime text,p_size integer,p_sha text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token); v_id uuid := gen_random_uuid(); v_path text; v_dup uuid;
begin
 perform codezero_private.screening_candidate_editable(c);
 if not exists(select 1 from public.screening_checks k where k.case_id=c.id and k.check_type=p_check)
  or p_file_name is null or char_length(btrim(p_file_name)) not between 1 and 160
  or p_mime not in ('application/pdf','image/png','image/jpeg','image/webp') or p_size is null or p_size not between 1 and 10485760
  or p_sha is null or p_sha !~ '^[a-f0-9]{64}$'
 then raise exception 'SCREENING_INVALID_EVIDENCE' using errcode='22023'; end if;
 if (select count(*) from public.screening_evidence_files f where f.case_id=c.id and f.redacted_at is null)>=60 then raise exception 'SCREENING_EVIDENCE_LIMIT' using errcode='22023'; end if;
 select id into v_dup from public.screening_evidence_files where case_id=c.id and sha256=p_sha and redacted_at is null and stored limit 1;
 if v_dup is not null then raise exception 'SCREENING_DUPLICATE_FILE' using errcode='22023'; end if;
 v_path := c.organization_id::text||'/'||c.id::text||'/'||v_id::text;
 insert into public.screening_evidence_files(id,organization_id,case_id,check_type,object_path,file_name,mime_type,size_bytes,uploaded_by,uploaded_by_kind,sha256,signature_ok)
 values(v_id,c.organization_id,c.id,p_check,v_path,btrim(p_file_name),p_mime,p_size,null,'candidate',p_sha,true);
 return jsonb_build_object('fileId',v_id,'objectPath',v_path);
end $$;

create or replace function public.screening_candidate_evidence_confirm(p_token text,p_file uuid,p_stored boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.screening_cases := codezero_private.screening_case_by_token(p_token); f public.screening_evidence_files;
begin
 select * into f from public.screening_evidence_files where id=p_file and case_id=c.id and uploaded_by_kind='candidate' and not stored for update;
 if not found then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if not p_stored then delete from public.screening_evidence_files where id=p_file; return false; end if;
 update public.screening_evidence_files set stored=true where id=p_file;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind,check_type,summary)
 values(f.organization_id,f.case_id,'evidence_added','candidate',f.check_type,left(f.file_name,400));
 return true;
end $$;

-- ───────────────────────── Reports ─────────────────────────
create or replace function codezero_private.screening_result_class(p_state text)
returns text language sql immutable set search_path='' as $$
 select case p_state when 'verified' then 'confirmed' when 'declared_only' then 'declared' when 'discrepant' then 'discrepant'
  when 'disputed' then 'discrepant' when 'inconclusive' then 'inconclusive' when 'not_applicable' then 'not_applicable' else 'pending' end
$$;

create or replace function public.screening_report_issue(p_case uuid,p_scope text,p_limitations text,p_template text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_ver int; v_code text; v_snap jsonb; v_hex text := upper(replace(gen_random_uuid()::text,'-','')); v_id uuid;
 v_brand jsonb;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'report.issue') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.status<>'reviewed' or c.workflow_status not in ('completed','inconclusive') or c.redacted_at is not null then raise exception 'SCREENING_REPORT_NOT_READY' using errcode='22023'; end if;
 select coalesce(max(version),0)+1 into v_ver from public.screening_reports where case_id=p_case;
 v_code := 'GS-'||substr(v_hex,1,4)||'-'||substr(v_hex,5,4)||'-'||substr(v_hex,9,4);
 select jsonb_build_object('name',coalesce(s.brand_name,o.name),'logo',s.brand_logo_url,'color',s.brand_primary_color,'footer',s.report_footer,
   'whiteLabel',coalesce(s.white_label,false),'demo',coalesce(s.is_demo,false)) into v_brand
  from public.organizations o left join public.screening_org_settings s on s.organization_id=o.id where o.id=c.organization_id;
 v_snap := jsonb_build_object(
  'brand',v_brand,'caseRef',upper(substr(c.id::text,1,8)),'caseId',c.id,'version',v_ver,'issuedAt',now(),'country',c.country,
  'candidate',c.candidate_name,'role',c.role_name,'client',(select name from public.screening_clients where id=c.client_id),
  'externalRef',c.external_ref,'outcome',c.workflow_status,'consentGrantedAt',c.consent_granted_at,'requestedAt',c.created_at,
  'scope',nullif(btrim(p_scope),''),'limitations',nullif(btrim(p_limitations),''),
  'investigator',(select coalesce(p.full_name,'') from public.profiles p where p.id=c.assigned_to),
  'qaReviewer',(select coalesce(p.full_name,'') from public.profiles p where p.id=c.qa_reviewed_by),
  'qaReviewedAt',c.qa_reviewed_at,
  'issuer',(select coalesce(p.full_name,'') from public.profiles p where p.id=(select auth.uid())),
  'checks',(select coalesce(jsonb_agg(jsonb_build_object('type',k.check_type,'state',k.state,'result',codezero_private.screening_result_class(k.state),
     'source',k.evidence_source,'sourceName',k.source_name,'consultedAt',k.source_consulted_at,'summary',k.evidence_summary,
     'discrepancy',k.discrepancy_note,'validUntil',k.valid_until,'checkedAt',k.checked_at) order by k.created_at),'[]')
    from public.screening_checks k where k.case_id=p_case and k.client_visible),
  'references',(select coalesce(jsonb_agg(jsonb_build_object('company',r.company,'status',r.status,'positionConfirmed',r.response->>'position_confirmed',
     'datesConfirmed',r.response->>'dates_confirmed','responsibilitiesConfirmed',r.response->>'responsibilities_confirmed','discrepancy',r.discrepancy_note)),'[]')
    from public.screening_reference_requests r where r.case_id=p_case and r.status in ('responded','verified')),
  'evidence',(select coalesce(jsonb_agg(jsonb_build_object('checkType',f.check_type,'docType',f.doc_type,'review',f.review_status,'sha256',f.sha256)),'[]')
    from public.screening_evidence_files f where f.case_id=p_case and f.stored and f.redacted_at is null and f.review_status='accepted'),
  'notice','Este informe documenta verificaciones realizadas por personas con el consentimiento de la persona candidata. No constituye una recomendación de contratación ni de rechazo.');
 insert into public.screening_reports(organization_id,case_id,version,authenticity_code,content_sha256,snapshot,template,issued_by)
 values(c.organization_id,p_case,v_ver,v_code,encode(sha256(convert_to(v_snap::text,'UTF8')),'hex'),v_snap,
   case when p_template in ('standard','executive','white_label') then p_template else 'standard' end,auth.uid())
 returning id into v_id;
 perform codezero_private.screening_audit(c.organization_id,p_case,'report_issued','reviewer',null,'v'||v_ver);
 return jsonb_build_object('reportId',v_id,'version',v_ver,'code',v_code);
end $$;

create or replace function public.screening_report_download(p_report uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.screening_reports; v_kind text;
begin
 select * into r from public.screening_reports where id=p_report;
 if not found then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if codezero_private.screening_case_visible(r.organization_id,r.case_id) then v_kind := 'reviewer';
 elsif r.client_visible and r.revoked_at is null and exists(select 1 from public.screening_cases c where c.id=r.case_id and c.client_visible
   and c.client_id is not null and codezero_private.screening_client_access(c.client_id,'download')) then v_kind := 'client';
 else raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind,summary)
 values(r.organization_id,r.case_id,'report_downloaded',auth.uid(),v_kind,'v'||r.version);
 return jsonb_build_object('snapshot',r.snapshot,'code',r.authenticity_code,'sha256',r.content_sha256,'template',r.template,'revoked',r.revoked_at is not null);
end $$;

create or replace function public.screening_report_revoke(p_report uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.screening_reports;
begin
 select * into r from public.screening_reports where id=p_report for update;
 if not found or not codezero_private.screening_can(r.organization_id,'report.issue') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 update public.screening_reports set revoked_at=now() where id=p_report and revoked_at is null;
 perform codezero_private.screening_audit(r.organization_id,r.case_id,'report_revoked','reviewer',null,'v'||r.version);
 return true;
end $$;

-- Public authenticity check: no personal data, only whether the code exists and its integrity hash.
create or replace function public.screening_report_verify(p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.screening_reports;
begin
 if p_code is null or upper(p_code) !~ '^GS-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$' then return null; end if;
 select * into r from public.screening_reports where authenticity_code=upper(p_code);
 if not found then return null; end if;
 return jsonb_build_object('issuer',r.snapshot->'brand'->>'name','caseRef',r.snapshot->>'caseRef','version',r.version,
  'issuedAt',r.created_at,'sha256',r.content_sha256,'revoked',r.revoked_at is not null,'redacted',coalesce((r.snapshot->>'redacted')::boolean,false));
end $$;

-- ───────────────────────── Client portal ─────────────────────────
create or replace function public.screening_client_portal()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if (select auth.uid()) is null then return '[]'::jsonb; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'clientId',cl.id,'clientName',cl.name,'organizationId',cl.organization_id,
   'brand',(select jsonb_build_object('name',coalesce(s.brand_name,o.name),'color',s.brand_primary_color,'logo',s.brand_logo_url)
      from public.organizations o left join public.screening_org_settings s on s.organization_id=o.id where o.id=cl.organization_id),
   'canRequest',u.can_request,'canDownload',u.can_download,'canViewBilling',u.can_view_billing,
   'credits',case when u.can_view_billing then cl.credit_balance end,
   'packages',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name)),'[]') from public.screening_packages p
      where p.organization_id=cl.organization_id and p.active and (p.client_id is null or p.client_id=cl.id)),
   'cases',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'ref',upper(substr(c.id::text,1,8)),'candidate',c.candidate_name,'role',c.role_name,
      'workflowStatus',c.workflow_status,'consentState',c.consent_state,'dueAt',c.due_at,'createdAt',c.created_at,
      'progress',(select case when count(*)=0 then 0 else round(100.0*count(*) filter (where k.state in ('verified','declared_only','discrepant','inconclusive','not_applicable'))/count(*)) end
         from public.screening_checks k where k.case_id=c.id),
      'openClarifications',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'question',q.question)),'[]') from public.screening_clarifications q
         where q.case_id=c.id and q.addressed_to='client' and q.status='open'),
      'reports',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'code',r.authenticity_code,'issuedAt',r.created_at)),'[]')
         from public.screening_reports r where r.case_id=c.id and r.client_visible and r.revoked_at is null)) order by c.created_at desc),'[]')
      from (select * from public.screening_cases x where x.client_id=cl.id and x.client_visible order by x.created_at desc limit 200) c),
   'usage',case when u.can_view_billing then (select coalesce(jsonb_agg(jsonb_build_object('kind',l.kind,'service',l.service_code,'credits',l.credits,
      'amountCents',l.amount_cents,'currency',l.currency,'status',l.status,'createdAt',l.created_at) order by l.created_at desc),'[]')
      from (select * from public.screening_usage_ledger y where y.client_id=cl.id order by y.created_at desc limit 100) l) end
  )),'[]'::jsonb)
  from public.screening_client_users u join public.screening_clients cl on cl.id=u.client_id
  where u.user_id=(select auth.uid()) and codezero_private.screening_client_access(cl.id,'read'));
end $$;

create or replace function public.screening_client_request_case(p_client uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cl public.screening_clients; v_pkg public.screening_packages; v_checks text[];
begin
 select * into cl from public.screening_clients where id=p_client;
 if not found or not codezero_private.screening_client_access(p_client,'request') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 select * into v_pkg from public.screening_packages where id=nullif(p->>'package_id','')::uuid and organization_id=cl.organization_id and active
  and (client_id is null or client_id=p_client);
 if not found then raise exception 'SCREENING_INVALID_PACKAGE' using errcode='22023'; end if;
 select array_agg(distinct s.check_type) into v_checks from public.screening_services s where s.organization_id=cl.organization_id and s.code=any(v_pkg.service_codes);
 -- Clients cannot request sensitive record checks directly; the investigator adds them with justification.
 if exists(select 1 from unnest(v_checks) x where codezero_private.screening_sensitive(x)) then raise exception 'SCREENING_JUSTIFICATION_REQUIRED' using errcode='22023'; end if;
 return codezero_private.screening_case_insert(cl.organization_id,p_client,p->>'name',p->>'email',p->>'role',coalesce(nullif(p->>'country',''),cl.country),
  v_checks,'normal',null,p->>'external_ref',v_pkg.id,'client',null);
exception when invalid_text_representation then raise exception 'SCREENING_INVALID_PACKAGE' using errcode='22023';
end $$;

create or replace function public.screening_client_answer(p_id uuid,p_text text)
returns boolean language plpgsql security definer set search_path='' as $$
declare q public.screening_clarifications; v_client uuid;
begin
 select * into q from public.screening_clarifications where id=p_id for update;
 select client_id into v_client from public.screening_cases where id=q.case_id;
 if not found or q.addressed_to<>'client' or v_client is null or not codezero_private.screening_client_access(v_client,'read') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if q.status<>'open' or char_length(btrim(coalesce(p_text,''))) not between 2 and 2000 then raise exception 'SCREENING_INVALID_CLARIFICATION' using errcode='22023'; end if;
 update public.screening_clarifications set response=btrim(p_text),status='answered',answered_at=now() where id=p_id;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind) values(q.organization_id,q.case_id,'clarification_answered',auth.uid(),'client');
 return true;
end $$;

-- ───────────────────────── Billing ─────────────────────────
create or replace function public.screening_credits_add(p_client uuid,p_credits integer,p_key text,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare cl public.screening_clients; v_inserted uuid; v_cur text;
begin
 select * into cl from public.screening_clients where id=p_client for update;
 if not found or not codezero_private.screening_can(cl.organization_id,'billing') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_credits is null or p_credits = 0 or abs(p_credits)>100000 or p_key is null or char_length(p_key) not between 6 and 160 then raise exception 'SCREENING_INVALID_CREDITS' using errcode='22023'; end if;
 select coalesce(currency,'MXN') into v_cur from public.screening_org_settings where organization_id=cl.organization_id;
 insert into public.screening_usage_ledger(organization_id,client_id,kind,credits,currency,status,idempotency_key,note,created_by)
 values(cl.organization_id,p_client,case when p_credits>0 then 'credit_purchase' else 'adjustment' end,p_credits,coalesce(v_cur,'MXN'),'manual','credits:'||p_key,nullif(btrim(p_note),''),auth.uid())
 on conflict(organization_id,idempotency_key) do nothing returning id into v_inserted;
 if v_inserted is null then return false; end if; -- duplicate request: nothing applied twice
 update public.screening_clients set credit_balance=credit_balance+p_credits where id=p_client;
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_CREDITS' using errcode='22023';
end $$;

-- Cancellation of a not-yet-started case refunds consumed credits / voids pending charges exactly once.
create or replace function public.screening_case_refund(p_case uuid,p_reason text)
returns integer language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; l record; v_n int := 0;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found or not codezero_private.screening_can(c.organization_id,'billing') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_reason,'')))<10 then raise exception 'SCREENING_NOTE_REQUIRED' using errcode='22023'; end if;
 for l in select * from public.screening_usage_ledger where case_id=p_case and kind in ('charge','credit_consumption') and status<>'void' loop
  insert into public.screening_usage_ledger(organization_id,client_id,case_id,service_code,kind,credits,amount_cents,currency,status,idempotency_key,note,created_by)
  values(l.organization_id,l.client_id,p_case,l.service_code,'refund',-l.credits,case when l.amount_cents is not null then -l.amount_cents end,l.currency,'manual','refund:'||l.id,left(p_reason,400),auth.uid())
  on conflict(organization_id,idempotency_key) do nothing;
  if found then
   if l.kind='credit_consumption' and l.client_id is not null then update public.screening_clients set credit_balance=credit_balance+(-l.credits) where id=l.client_id; end if;
   update public.screening_usage_ledger set status='void' where id=l.id;
   v_n := v_n+1;
  end if;
 end loop;
 perform codezero_private.screening_audit(c.organization_id,p_case,'billing_refund','reviewer',null,v_n::text);
 return v_n;
end $$;

create or replace function public.screening_quote_create(p_org uuid,p_client uuid,p_items jsonb,p_valid_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.screening_org_settings; it jsonb; v_items jsonb := '[]'; v_sub bigint := 0; v_units int := 0; v_missing boolean := false;
 v_svc public.screening_services; v_qty int; v_disc_bp int; v_disc bigint; v_tax bigint; v_id uuid;
begin
 if not codezero_private.screening_can(p_org,'billing') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'SCREENING_INVALID_QUOTE' using errcode='22023'; end if;
 select * into s from public.screening_org_settings where organization_id=p_org;
 for it in select * from jsonb_array_elements(p_items) loop
  v_qty := (it->>'quantity')::int;
  select * into v_svc from public.screening_services where organization_id=p_org and code=it->>'service';
  if v_svc.id is null or v_qty is null or v_qty not between 1 and 100000 then raise exception 'SCREENING_INVALID_QUOTE' using errcode='22023'; end if;
  if v_svc.price_cents is null then v_missing := true; end if;
  v_items := v_items || jsonb_build_object('service',v_svc.code,'name',v_svc.name,'quantity',v_qty,'unitCents',v_svc.price_cents,
    'lineCents',case when v_svc.price_cents is not null then v_svc.price_cents*v_qty end);
  v_sub := v_sub + coalesce(v_svc.price_cents,0)*v_qty; v_units := v_units + v_qty;
 end loop;
 select coalesce(max(percent_bp),0) into v_disc_bp from public.screening_volume_discounts where organization_id=p_org and min_units<=v_units;
 v_disc := (v_sub*v_disc_bp)/10000; v_tax := ((v_sub-v_disc)*coalesce(s.tax_rate_bp,0))/10000;
 insert into public.screening_quotes(organization_id,client_id,items,subtotal_cents,discount_cents,tax_cents,total_cents,currency,valid_until,missing_prices,created_by)
 values(p_org,p_client,v_items,case when v_missing then null else v_sub end,case when v_missing then null else v_disc end,
  case when v_missing then null else v_tax end,case when v_missing then null else v_sub-v_disc+v_tax end,coalesce(s.currency,'MXN'),
  current_date+greatest(least(coalesce(p_valid_days,15),90),1),v_missing,auth.uid()) returning id into v_id;
 return jsonb_build_object('quoteId',v_id,'missingPrices',v_missing,'totalCents',case when v_missing then null else v_sub-v_disc+v_tax end);
exception when invalid_text_representation then raise exception 'SCREENING_INVALID_QUOTE' using errcode='22023';
end $$;

create or replace function public.screening_discount_save(p_org uuid,p_min integer,p_bp integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not codezero_private.screening_can(p_org,'billing') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_bp is null or p_bp=0 then delete from public.screening_volume_discounts where organization_id=p_org and min_units=p_min; return true; end if;
 insert into public.screening_volume_discounts(organization_id,min_units,percent_bp) values(p_org,p_min,p_bp)
 on conflict(organization_id,min_units) do update set percent_bp=excluded.percent_bp;
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_QUOTE' using errcode='22023';
end $$;

-- ───────────────────────── Integrations ─────────────────────────
create or replace function public.screening_integration_save(p_org uuid,p jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_status text := coalesce(p->>'status','pending_configuration');
begin
 if not codezero_private.screening_can(p_org,'integrations') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 -- 'active' is only reachable through screening_integration_activate after a successful server-side test.
 if v_status not in ('pending_configuration','configured_disabled','suspended') then raise exception 'SCREENING_INVALID_INTEGRATION' using errcode='22023'; end if;
 insert into public.screening_integrations(organization_id,adapter_key,name,country,verification_type,provider,credential_ref,legal_authorization_ref,
  status,rate_limit_per_minute,cost_per_query_cents,max_retries,alert_email)
 values(p_org,p->>'adapter_key',btrim(p->>'name'),nullif(upper(p->>'country'),''),p->>'verification_type',btrim(p->>'provider'),
  nullif(btrim(p->>'credential_ref'),''),nullif(btrim(p->>'legal_authorization_ref'),''),v_status,coalesce((p->>'rate_limit_per_minute')::int,10),
  nullif(p->>'cost_per_query_cents','')::bigint,coalesce((p->>'max_retries')::int,2),nullif(lower(btrim(p->>'alert_email')),''))
 on conflict(organization_id,adapter_key) do update set name=excluded.name,country=excluded.country,verification_type=excluded.verification_type,
  provider=excluded.provider,credential_ref=excluded.credential_ref,legal_authorization_ref=excluded.legal_authorization_ref,status=excluded.status,
  rate_limit_per_minute=excluded.rate_limit_per_minute,cost_per_query_cents=excluded.cost_per_query_cents,max_retries=excluded.max_retries,
  alert_email=excluded.alert_email,updated_at=now()
 returning id into v_id;
 insert into public.screening_integration_events(organization_id,integration_id,kind,ok,detail,actor_id) values(p_org,v_id,'config_change',true,v_status,auth.uid());
 return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'SCREENING_INVALID_INTEGRATION' using errcode='22023';
end $$;

create or replace function public.screening_integration_log(p_id uuid,p_kind text,p_ok boolean,p_detail text)
returns boolean language plpgsql security definer set search_path='' as $$
declare i public.screening_integrations;
begin
 select * into i from public.screening_integrations where id=p_id for update;
 if not found or not codezero_private.screening_can(i.organization_id,'integrations') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_integration_events(organization_id,integration_id,kind,ok,detail,actor_id) values(i.organization_id,p_id,p_kind,p_ok,left(p_detail,400),auth.uid());
 if p_kind='connection_test' then
  update public.screening_integrations set last_test_at=now(),last_test_ok=p_ok,
   status=case when not p_ok and status='active' then 'error' else status end where id=p_id;
 end if;
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_INTEGRATION' using errcode='22023';
end $$;

-- Activation requires legal authorization reference, a server-side credential reference and a passing test
-- in the last 10 minutes. The server only calls this for adapters that have a real implementation.
create or replace function public.screening_integration_activate(p_id uuid,p_active boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare i public.screening_integrations;
begin
 select * into i from public.screening_integrations where id=p_id for update;
 if not found or not codezero_private.screening_can(i.organization_id,'integrations') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if p_active and (not coalesce(i.last_test_ok,false) or i.last_test_at<now()-interval '10 minutes') then raise exception 'SCREENING_INTEGRATION_NOT_TESTED' using errcode='22023'; end if;
 update public.screening_integrations set status=case when p_active then 'active' else 'configured_disabled' end,updated_at=now() where id=p_id;
 insert into public.screening_integration_events(organization_id,integration_id,kind,ok,detail,actor_id) values(i.organization_id,p_id,'config_change',true,case when p_active then 'active' else 'configured_disabled' end,auth.uid());
 return true;
exception when check_violation then raise exception 'SCREENING_INTEGRATION_NOT_AUTHORIZED' using errcode='22023';
end $$;

create or replace function public.screening_incident_report(p_org uuid,p_severity text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if codezero_private.screening_operator_role(p_org) is null then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_security_incidents(organization_id,severity,description,reported_by) values(p_org,p_severity,btrim(p_description),auth.uid()) returning id into v_id;
 return v_id;
exception when check_violation then raise exception 'SCREENING_INVALID_INCIDENT' using errcode='22023';
end $$;

create or replace function public.screening_incident_update(p_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_security_incidents where id=p_id;
 if v_org is null or not codezero_private.screening_can(v_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 update public.screening_security_incidents set status=p_status,resolved_at=case when p_status='resolved' then now() end where id=p_id;
 return true;
exception when check_violation then raise exception 'SCREENING_INVALID_INCIDENT' using errcode='22023';
end $$;

-- Access log for case views (deduplicated to one entry per person per case per hour).
create or replace function public.screening_case_viewed(p_case uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_case_visible(v_org,p_case) then return false; end if;
 if not exists(select 1 from public.screening_audit_events where case_id=p_case and event_kind='case_viewed' and actor_id=(select auth.uid())
   and occurred_at>now()-interval '1 hour') then
  perform codezero_private.screening_audit(v_org,p_case,'case_viewed','reviewer',null,null);
 end if;
 return true;
end $$;

-- ───────────────────────── Metrics (aggregates only, never per-person scoring) ─────────────────────────
create or replace function public.screening_metrics(p_org uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_from timestamptz := coalesce(p_from,current_date-90)::timestamptz; v_to timestamptz := (coalesce(p_to,current_date)+1)::timestamptz;
begin
 if not codezero_private.screening_can(p_org,'metrics.read') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 return (with cs as (select * from public.screening_cases where organization_id=p_org and created_at>=v_from and created_at<v_to)
 select jsonb_build_object(
  'requested',(select count(*) from cs),
  'completed',(select count(*) from cs where workflow_status in ('completed','inconclusive','archived') and reviewed_at is not null),
  'pending',(select count(*) from cs where workflow_status not in ('completed','inconclusive','cancelled','archived')),
  'cancelled',(select count(*) from cs where workflow_status='cancelled'),
  'overdue',(select count(*) from cs where due_at<now() and workflow_status not in ('completed','inconclusive','cancelled','archived')),
  'avgResolutionHours',(select round(avg(extract(epoch from (reviewed_at-created_at))/3600)::numeric,1) from cs where reviewed_at is not null),
  'slaMet',(select count(*) from cs where reviewed_at is not null and (due_at is null or reviewed_at<=due_at)),
  'slaMissed',(select count(*) from cs where reviewed_at is not null and due_at is not null and reviewed_at>due_at),
  'clarifications',(select count(*) from public.screening_clarifications q join cs on cs.id=q.case_id),
  'discrepantChecks',(select count(*) from public.screening_checks k join cs on cs.id=k.case_id where k.state in ('discrepant','disputed')),
  'byStatus',(select coalesce(jsonb_object_agg(workflow_status,n),'{}') from (select workflow_status,count(*) n from cs group by 1) x),
  'byCountry',(select coalesce(jsonb_object_agg(country,n),'{}') from (select country,count(*) n from cs group by 1) x),
  'byClient',(select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(cl.name,'(interno)'),'cases',x.n,
     'revenueCents',(select sum(l.amount_cents) from public.screening_usage_ledger l where l.organization_id=p_org and l.kind in ('charge','refund')
        and l.created_at>=v_from and l.created_at<v_to and l.client_id is not distinct from x.client_id),
     'providerCostCents',(select sum(l.provider_cost_cents) from public.screening_usage_ledger l where l.organization_id=p_org and l.kind in ('charge','credit_consumption')
        and l.status<>'void' and l.created_at>=v_from and l.created_at<v_to and l.client_id is not distinct from x.client_id),
     'creditsUsed',(select -sum(l.credits) from public.screening_usage_ledger l where l.organization_id=p_org and l.kind='credit_consumption' and l.status<>'void'
        and l.created_at>=v_from and l.created_at<v_to and l.client_id is not distinct from x.client_id)) order by x.n desc),'[]')
     from (select client_id,count(*) n from cs group by 1) x left join public.screening_clients cl on cl.id=x.client_id),
  'byInvestigator',(select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(p.full_name,'—'),'open',x.open,'closed',x.closed) order by x.open desc),'[]')
     from (select assigned_to,count(*) filter (where workflow_status not in ('completed','inconclusive','cancelled','archived')) open,
           count(*) filter (where reviewed_at is not null) closed from cs where assigned_to is not null group by 1) x
     left join public.profiles p on p.id=x.assigned_to),
  'byService',(select coalesce(jsonb_object_agg(check_type,n),'{}') from (select k.check_type,count(*) n from public.screening_checks k join cs on cs.id=k.case_id group by 1) x),
  'revenueCents',(select sum(amount_cents) from public.screening_usage_ledger where organization_id=p_org and kind in ('charge','refund') and status<>'void' and created_at>=v_from and created_at<v_to),
  'providerCostCents',(select sum(provider_cost_cents) from public.screening_usage_ledger where organization_id=p_org and kind in ('charge','credit_consumption') and status<>'void' and created_at>=v_from and created_at<v_to),
  'pendingPricing',(select count(*) from public.screening_usage_ledger where organization_id=p_org and status='pending_pricing' and created_at>=v_from and created_at<v_to),
  'creditsConsumed',(select coalesce(-sum(credits),0) from public.screening_usage_ledger where organization_id=p_org and kind='credit_consumption' and status<>'void' and created_at>=v_from and created_at<v_to),
  'from',v_from,'to',v_to));
end $$;

-- ───────────────────────── Retention for closed cases ─────────────────────────
create or replace function public.screening_retention_sweep_closed(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; v_paths jsonb := '[]'; v_n int := 0;
begin
 for r in select c.id,c.organization_id from public.screening_cases c join public.screening_org_settings s on s.organization_id=c.organization_id
   where c.redacted_at is null and c.workflow_status in ('completed','inconclusive','archived')
     and coalesce(c.reviewed_at,c.updated_at)<=now()-make_interval(days=>s.retention_days)
   order by c.updated_at limit least(greatest(p_limit,1),500) for update of c skip locked
 loop
  select v_paths || coalesce(jsonb_agg(f.object_path),'[]') into v_paths from public.screening_evidence_files f where f.case_id=r.id;
  update public.screening_evidence_files set redacted_at=now(),file_name='archivo-retirado' where case_id=r.id and redacted_at is null;
  update public.screening_checks set evidence_summary=null,evidence_source=null where case_id=r.id;
  update public.screening_audit_events set summary=null where case_id=r.id and event_kind in ('evidence_added','evidence_downloaded');
  update public.screening_cases set candidate_name='Datos retirados',candidate_email='retirado@redacted.invalid',redacted_at=now(),
   workflow_status='archived',updated_at=now() where id=r.id;
  insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_kind,summary) values(r.organization_id,r.id,'evidence_redacted','system','retention');
  v_n := v_n+1;
 end loop;
 return jsonb_build_object('redactedCases',v_n,'objectPaths',v_paths);
end $$;

-- ───────────────────────── Demo environment (fictitious data, demo organizations only) ─────────────────────────
create or replace function public.screening_demo_seed(p_org uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare s public.screening_org_settings; v_client uuid; v_res jsonb; i int; v_names text[] := array['Ana Demo Ficticia','Luis Ejemplo Prueba','Carla Muestra Demo','Jorge Ficticio Test'];
begin
 select * into s from public.screening_org_settings where organization_id=p_org;
 if not found or not s.is_demo then raise exception 'SCREENING_DEMO_ONLY' using errcode='42501'; end if;
 if not codezero_private.screening_can(p_org,'config') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 insert into public.screening_clients(organization_id,name,country,contact_email) values(p_org,'Cliente Demo S.A. (ficticio)','PE','cliente@demo.invalid')
  on conflict(organization_id,name) do update set active=true returning id into v_client;
 for i in 1..array_length(v_names,1) loop
  v_res := codezero_private.screening_case_insert(p_org,v_client,v_names[i],'persona'||i||'@demo.invalid','Puesto demo '||i,
   case when i%2=0 then 'PE' else 'MX' end,array['identity','employment','references','education'],'normal',null,'DEMO-'||i,null,'reviewer',null);
 end loop;
 return array_length(v_names,1);
end $$;

-- Organizations where the signed-in user holds a module role (drives navigation; RLS still decides data).
create or replace function public.screening_my_roles()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('organizationId',x.organization_id,'name',x.name,'role',x.role,
   'permissions',(select coalesce(jsonb_agg(p),'[]') from unnest(array['case.read','case.write','check.update','assign','qa','report.issue',
     'reference.manage','document.review','metrics.read','config','billing','clients','integrations']) p
     where codezero_private.screening_can(x.organization_id,p))) order by x.name),'[]'::jsonb)
 from (select m.organization_id,o.name,codezero_private.screening_operator_role(m.organization_id) role
   from public.organization_memberships m join public.organizations o on o.id=m.organization_id
   where m.user_id=(select auth.uid()) and m.active) x
 where x.role is not null
$$;

-- Minimal people directory for assignment screens (name + roles of active members; operators only).
create or replace function public.screening_people(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not codezero_private.screening_can(p_org,'case.read') then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id,'name',coalesce(nullif(btrim(p.full_name),''),'Miembro '||left(m.user_id::text,4)),
   'memberRole',m.role,'operatorRole',o.role,'operatorActive',coalesce(o.active,false),'maxOpen',o.max_open_cases,'available',o.available,
   'extra',o.extra_permissions,'revoked',o.revoked_permissions,
   'openCases',(select count(*) from public.screening_cases c where c.organization_id=p_org and c.assigned_to=m.user_id
      and c.workflow_status not in ('completed','inconclusive','cancelled','archived'))) order by p.full_name),'[]'::jsonb)
  from public.organization_memberships m left join public.profiles p on p.id=m.user_id
  left join public.screening_operators o on o.organization_id=m.organization_id and o.user_id=m.user_id
  where m.organization_id=p_org and m.active);
end $$;

-- ───────────────────────── Grants ─────────────────────────
do $$ declare f text; begin
 foreach f in array array[
  'screening_settings_save(uuid,jsonb)','screening_operator_save(uuid,uuid,text,boolean,integer,text[],text[])',
  'screening_policy_save(uuid,text,text,boolean,text,text,integer,text,boolean)',
  'screening_service_save(uuid,text,text,text,text,bigint,text,bigint,integer,integer,boolean)',
  'screening_package_save(uuid,uuid,text,text[],uuid,boolean)','screening_client_save(uuid,uuid,text,text,text,text,boolean,integer)',
  'screening_client_invite(uuid,text)','screening_client_invite_accept(text)','screening_client_user_set(uuid,uuid,boolean,boolean,boolean,boolean)',
  'screening_case_create_v2(uuid,jsonb)','screening_case_bulk_create(uuid,jsonb,text[],uuid)','screening_case_update(uuid,jsonb)',
  'screening_case_assign(uuid,uuid)','screening_case_auto_assign(uuid)','screening_case_set_workflow(uuid,text,text)',
  'screening_check_add(uuid,text,text)','screening_check_record(uuid,text,jsonb)','screening_check_assign(uuid,text,uuid,timestamptz)',
  'screening_case_submit_qa(uuid)','screening_case_qa_decide(uuid,boolean,text)',
  'screening_declaration_save(uuid,uuid,text,jsonb)','screening_declaration_status(uuid,text)','screening_comment_add(uuid,text)',
  'screening_clarification_request(uuid,text,text,text,timestamptz)','screening_clarification_close(uuid)','screening_privacy_resolve(uuid,text,text)',
  'screening_reference_create(uuid,uuid,text,text,text,text)','screening_reference_mark_sent(uuid,boolean)','screening_reference_verify(uuid,boolean,text)',
  'screening_contact_attempt_add(uuid,uuid,text,text,text)','screening_document_review(uuid,text,text,text,date,jsonb)',
  'screening_evidence_fingerprint(uuid,text,boolean,text)',
  'screening_report_issue(uuid,text,text,text)','screening_report_download(uuid)','screening_report_revoke(uuid)',
  'screening_client_portal()','screening_client_request_case(uuid,jsonb)','screening_client_answer(uuid,text)',
  'screening_credits_add(uuid,integer,text,text)','screening_case_refund(uuid,text)','screening_quote_create(uuid,uuid,jsonb,integer)',
  'screening_discount_save(uuid,integer,integer)','screening_integration_save(uuid,jsonb)','screening_integration_log(uuid,text,boolean,text)',
  'screening_integration_activate(uuid,boolean)','screening_incident_report(uuid,text,text)','screening_incident_update(uuid,text)',
  'screening_case_viewed(uuid)','screening_metrics(uuid,date,date)','screening_my_roles()','screening_people(uuid)','screening_demo_seed(uuid)'] loop
  execute format('revoke all on function public.%s from public,anon,authenticated', f);
  execute format('grant execute on function public.%s to authenticated', f);
 end loop;
 -- Bearer-token endpoints for candidates and referees (no account required).
 foreach f in array array['screening_reference_preview(text)','screening_reference_submit(text,jsonb)','screening_report_verify(text)',
  'screening_candidate_portal(text)','screening_candidate_declaration(text,uuid,text,jsonb)','screening_candidate_withdraw_declaration(text,uuid)',
  'screening_candidate_clarification(text,uuid,text)','screening_candidate_privacy_request(text,text,text)',
  'screening_candidate_evidence_register(text,text,text,text,integer,text)','screening_candidate_evidence_confirm(text,uuid,boolean)'] loop
  execute format('revoke all on function public.%s from public,anon,authenticated', f);
  execute format('grant execute on function public.%s to anon,authenticated', f);
 end loop;
 foreach f in array array['screening_reference_reminders_due(integer)','screening_reference_reminder_logged(uuid)','screening_retention_sweep_closed(integer)'] loop
  execute format('revoke all on function public.%s from public,anon,authenticated', f);
  execute format('grant execute on function public.%s to service_role', f);
 end loop;
end $$;
revoke all on function codezero_private.screening_operator_role(uuid),codezero_private.screening_can(uuid,text),
 codezero_private.screening_case_visible(uuid,uuid),codezero_private.screening_client_access(uuid,text) from public,anon;
grant execute on function codezero_private.screening_operator_role(uuid),codezero_private.screening_can(uuid,text),
 codezero_private.screening_case_visible(uuid,uuid),codezero_private.screening_client_access(uuid,text) to authenticated;
revoke all on function codezero_private.screening_case_insert(uuid,uuid,text,text,text,text,text[],text,timestamptz,text,uuid,text,text),
 codezero_private.screening_auto_assign_core(uuid),codezero_private.screening_audit(uuid,uuid,text,text,text,text) from public,anon,authenticated;
commit;
