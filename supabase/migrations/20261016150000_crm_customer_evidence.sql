-- CRM-owned, immutable manual evidence: adoption and customer feedback.
-- No product telemetry claimed; does not access other modules.
-- Apply only in ephemeral isolated QA after prior CRM migrations.
begin;

create table public.crm_adoption_observations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  account_id uuid not null,
  adoption_percent smallint not null check(adoption_percent between 0 and 100),
  source text not null check(source in ('customer_reported','csm_observed')),
  evidence_note text not null check(length(trim(evidence_note)) between 4 and 1000),
  observed_on date not null default current_date check(observed_on <= current_date),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,account_id)
    references public.crm_accounts(organization_id,id) on delete restrict
);
create index crm_adoption_account_latest_idx
  on public.crm_adoption_observations(organization_id,account_id,observed_on desc,created_at desc);

create table public.crm_customer_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  account_id uuid not null,
  nps_rating smallint not null check(nps_rating between 0 and 10),
  source text not null check(source in ('customer_reported','csm_recorded')),
  evidence_note text not null check(length(trim(evidence_note)) between 4 and 1000),
  observed_on date not null default current_date check(observed_on <= current_date),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,account_id)
    references public.crm_accounts(organization_id,id) on delete restrict
);
create index crm_feedback_account_latest_idx
  on public.crm_customer_feedback(organization_id,account_id,observed_on desc,created_at desc);

-- Immutable, append-only observations; supersede with a new timestamped record.
-- No UPDATE or DELETE granted to authenticated roles.
do $$
declare entity text;
begin
  foreach entity in array array['crm_adoption_observations','crm_customer_feedback'] loop
    execute format('create trigger crm_stamp before insert or update on public.%I for each row execute function crm_private.stamp_mutation()',entity);
    execute format('create trigger crm_log after insert or update on public.%I for each row execute function crm_private.write_audit()',entity);
    execute format('alter table public.%I enable row level security',entity);
    execute format('revoke all on public.%I from public,anon,authenticated',entity);
    execute format('grant select,insert on public.%I to authenticated',entity);
    execute format('grant all on public.%I to service_role',entity);
    execute format('create policy crm_read on public.%I for select to authenticated using(crm_private.crm_access(organization_id,false))',entity);
    execute format('create policy crm_create on public.%I for insert to authenticated with check(crm_private.crm_access(organization_id,true) and created_by=(select auth.uid()))',entity);
  end loop;
end $$;

-- Latest observation per account, not averaged over different periods.
-- PostgreSQL 15+: security_invoker enforces underlying CRM RLS.
create view public.crm_account_evidence with (security_invoker=true) as
select a.organization_id, a.id as account_id,
  adoption.adoption_percent, adoption.source as adoption_source,
  adoption.observed_on as adoption_observed_on,
  feedback.nps_rating, feedback.source as feedback_source,
  feedback.observed_on as feedback_observed_on
from public.crm_accounts a
left join lateral (
  select x.adoption_percent,x.source,x.observed_on
  from public.crm_adoption_observations x
  where x.organization_id=a.organization_id and x.account_id=a.id
  order by x.observed_on desc,x.created_at desc,x.id desc limit 1
) adoption on true
left join lateral (
  select f.nps_rating,f.source,f.observed_on
  from public.crm_customer_feedback f
  where f.organization_id=a.organization_id and f.account_id=a.id
  order by f.observed_on desc,f.created_at desc,f.id desc limit 1
) feedback on true;
revoke all on public.crm_account_evidence from public,anon;
grant select on public.crm_account_evidence to authenticated,service_role;

-- Counts every milestone regardless of the frontend's paginated sample.
create view public.crm_onboarding_summary with (security_invoker=true) as
select a.organization_id,a.id as account_id,
 count(m.id)::integer as milestone_count,
 count(m.id) filter(where m.status='done')::integer as completed_count
from public.crm_accounts a
left join public.crm_onboarding_milestones m
  on m.organization_id=a.organization_id and m.account_id=a.id
group by a.organization_id,a.id;
revoke all on public.crm_onboarding_summary from public,anon;
grant select on public.crm_onboarding_summary to authenticated,service_role;
commit;
