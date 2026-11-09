-- Harkat · Communications Hub, draft-only foundation.
-- Sending is deliberately absent: this migration cannot email anyone, incur costs,
-- or enroll a person in an outbound sequence.
begin;

create table if not exists public.harkat_communication_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id),
  audience text not null check (audience in ('clients','prospects','lost','churn')),
  category text not null check (category in ('marketing','product_update','service_notice','critical_incident')),
  title text not null check (length(btrim(title)) between 3 and 160),
  subject text not null check (length(btrim(subject)) between 3 and 180),
  body text not null check (length(btrim(body)) between 10 and 12000),
  status text not null default 'draft' check (status='draft'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint harkat_communication_operational_clients_only check (
    category not in ('service_notice','critical_incident') or audience='clients'
  )
);
create index if not exists harkat_communication_campaigns_recent_idx
  on public.harkat_communication_campaigns (created_at desc);

-- Every recipient must have a verifiable permission record before a commercial
-- dispatch can be designed. An unknown email is NOT opted in by default.
-- Global blocks also apply to essential operational notices.
create table if not exists public.harkat_communication_preferences (
  email text primary key
    check (email=lower(btrim(email)) and length(email) between 5 and 254),
  marketing_opt_in_at timestamptz,
  marketing_consent_source text check (marketing_consent_source is null or length(marketing_consent_source)<=250),
  marketing_opt_out_at timestamptz,
  blocked_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint harkat_communication_consent_source_present check (
    marketing_opt_in_at is null or (marketing_consent_source is not null and length(btrim(marketing_consent_source))>0)
  )
);
comment on table public.harkat_communication_campaigns is
  'Owner-only Harkat communication drafts. Sending, scheduling and recipient snapshots not enabled.';
comment on table public.harkat_communication_preferences is
  'Owner-controlled consent/suppression evidence. Unknown consent is not opt-in.';

alter table public.harkat_communication_campaigns enable row level security;
alter table public.harkat_communication_preferences enable row level security;
revoke all on public.harkat_communication_campaigns from public, anon, authenticated;
revoke all on public.harkat_communication_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.harkat_communication_campaigns to service_role;
grant select, insert, update on public.harkat_communication_preferences to service_role;
commit;
