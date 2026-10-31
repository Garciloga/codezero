-- Training Campaigns: per-recipient processing audit (not a delivery receipt).
-- All writes are server-only after validating active membership and live course assignment.
create table if not exists public.suite_training_campaign_results (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 campaign_id uuid not null references public.suite_training_campaigns(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 decision text not null check(decision in ('internal_created','not_created_or_suppressed','not_eligible')),
 email_queued boolean not null default false,
 processed_at timestamptz not null default now(),
 primary key(campaign_id,recipient_id)
);
create index if not exists suite_campaign_results_by_org on public.suite_training_campaign_results(organization_id,campaign_id);
alter table public.suite_training_campaign_results enable row level security;
create policy "Campaign processing visible only to authorized campaign managers"
 on public.suite_training_campaign_results for select to authenticated using (
 exists(select 1 from public.suite_training_campaigns c
  where c.id=suite_training_campaign_results.campaign_id
  and c.organization_id=suite_training_campaign_results.organization_id)
);
revoke all privileges on table public.suite_training_campaign_results from public,anon,authenticated;
grant select on table public.suite_training_campaign_results to authenticated;
grant all privileges on table public.suite_training_campaign_results to service_role;
