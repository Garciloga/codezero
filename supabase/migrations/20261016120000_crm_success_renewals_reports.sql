-- CRM expansion: success plans, renewal classification, reliable per-tenant metrics.
-- Apply only after 20261016110000_crm_enterprise_core.sql in an isolated approved database.
begin;
alter table public.crm_opportunities
  add column opportunity_type text not null default 'new_business'
  check(opportunity_type in ('new_business','renewal','expansion'));
grant update(opportunity_type) on public.crm_opportunities to authenticated;

create table public.crm_success_plans (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 account_id uuid not null,
 title text not null check(length(trim(title)) between 2 and 160),
 objective text not null check(length(trim(objective)) between 2 and 1200),
 status text not null default 'planned' check(status in ('planned','active','paused','completed')),
 progress_percent smallint not null default 0 check(progress_percent between 0 and 100),
 target_on date,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,account_id) references public.crm_accounts(organization_id,id) on delete restrict,
 check(status <> 'completed' or progress_percent = 100),
 unique(organization_id,id)
);
create index crm_success_plans_org_idx on public.crm_success_plans(organization_id,account_id,status,target_on);
create trigger crm_stamp before insert or update on public.crm_success_plans
 for each row execute function crm_private.stamp_mutation();
create trigger crm_log after insert or update on public.crm_success_plans
 for each row execute function crm_private.write_audit();
alter table public.crm_success_plans enable row level security;
revoke all on public.crm_success_plans from public,anon,authenticated;
grant select,insert on public.crm_success_plans to authenticated;
grant update(status,progress_percent,target_on,objective,title) on public.crm_success_plans to authenticated;
grant all on public.crm_success_plans to service_role;
create policy crm_read on public.crm_success_plans for select to authenticated
 using(crm_private.crm_access(organization_id,false));
create policy crm_create on public.crm_success_plans for insert to authenticated
 with check(crm_private.crm_access(organization_id,true) and created_by=(select auth.uid()));
create policy crm_edit on public.crm_success_plans for update to authenticated
 using(crm_private.crm_access(organization_id,true))
 with check(crm_private.crm_access(organization_id,true) and created_by is not null);

-- PostgreSQL 15+ SECURITY INVOKER ensures policies of underlying CRM tables apply.
create view public.crm_account_signals with (security_invoker = true) as
select a.organization_id, a.id as account_id,
 (select max(x.occurred_at) from public.crm_activities x
   where x.organization_id=a.organization_id and x.account_id=a.id) as last_interaction_at,
 (select count(*) from public.crm_tasks t
   where t.organization_id=a.organization_id and t.account_id=a.id
     and t.state='open' and t.due_on < current_date) as overdue_open_tasks,
 exists(select 1 from public.crm_opportunities o
   where o.organization_id=a.organization_id and o.account_id=a.id
     and o.opportunity_type='renewal' and o.stage not in ('won','lost')) as has_active_renewal_opportunity,
 a.renewal_on
from public.crm_accounts a;
revoke all on public.crm_account_signals from public,anon;
grant select on public.crm_account_signals to authenticated,service_role;

create view public.crm_pipeline_summary with (security_invoker = true) as
select organization_id,stage,currency,opportunity_type,
 -- Encode large aggregate figures as decimal strings: JSON numbers may lose cents.
 count(*)::text as opportunity_count,
 coalesce(sum(amount_cents),0)::text as amount_cents
from public.crm_opportunities
group by organization_id,stage,currency,opportunity_type;
revoke all on public.crm_pipeline_summary from public,anon;
grant select on public.crm_pipeline_summary to authenticated,service_role;

commit;
