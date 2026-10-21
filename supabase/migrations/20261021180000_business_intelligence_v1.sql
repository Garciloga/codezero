-- Garciloga · F9 Business Intelligence v1 (production migration).
-- BI-owned objects only: no source-domain table is altered.
-- Readers: invoker-security view under RLS (owner/admin of an active organization).
-- Producer: public.bi_refresh_daily_metrics(day), executable only by service_role
-- (daily scheduler at /api/cron/bi-refresh). Live reads in the app stay gated by
-- GARCILOGA_BI_APPROVED_VIEW=1 until the activation checklist is signed off.
begin;

-- Idempotent over the earlier review candidate (docs/business-intelligence/schema-review.sql),
-- which some environments already applied.
create table if not exists public.bi_daily_metrics_v1 (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 day date not null,
 segment text not null,
 metric text not null,
 value bigint not null,
 refreshed_at timestamptz not null default now(),
 primary key(organization_id,day,segment,metric),
 -- Only organization totals: granular cohorts would be readable through the Data API.
 constraint bi_segment_check check(segment='overall'),
 constraint bi_metric_check check(metric in (
  'daily_active_users','registered_users','activity_events',
  'active_customers','active_employees',
  'tickets_created','tickets_resolved',
  'revenue_cents','paid_subscriptions'
 )),
 constraint bi_nonnegative_check check(value >= 0 and value <= 9007199254740991)
);
alter table public.bi_daily_metrics_v1 add column if not exists refreshed_at timestamptz not null default now();
do $$begin
 if not exists(select 1 from pg_constraint where conrelid='public.bi_daily_metrics_v1'::regclass and contype='f') then
  alter table public.bi_daily_metrics_v1 add constraint bi_daily_metrics_v1_organization_fkey
   foreign key(organization_id) references public.organizations(id) on delete cascade;
 end if;
end$$;
alter table public.bi_daily_metrics_v1 enable row level security;
alter table public.bi_daily_metrics_v1 force row level security;
revoke all on public.bi_daily_metrics_v1 from public, anon, authenticated;
grant select on public.bi_daily_metrics_v1 to authenticated;
grant all on public.bi_daily_metrics_v1 to service_role;

-- Definer helper avoids depending on the RLS of memberships/organizations/profiles
-- inside the policy, and only ever answers for the calling user.
create or replace function codezero_private.bi_can_read_organization(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null and exists(
  select 1 from public.organization_memberships m
  join public.organizations o on o.id=m.organization_id
  join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org
   and m.user_id=(select auth.uid())
   and m.active is true
   and m.role in ('owner','admin')
   and o.active is true
   and p.status='active'
 )
$$;
revoke all on function codezero_private.bi_can_read_organization(uuid) from public, anon;
grant execute on function codezero_private.bi_can_read_organization(uuid) to authenticated, service_role;

drop policy if exists bi_org_admin_select_v1 on public.bi_daily_metrics_v1;
create policy bi_org_admin_select_v1 on public.bi_daily_metrics_v1
 for select to authenticated
 using (codezero_private.bi_can_read_organization(organization_id));

create or replace view public.organization_bi_daily_v1
 with (security_invoker=true, security_barrier=true)
 as select organization_id,day,segment,metric,value from public.bi_daily_metrics_v1;
revoke all on public.organization_bi_daily_v1 from public, anon, authenticated;
grant select on public.organization_bi_daily_v1 to authenticated;

-- Source connectors. A metric is only produced for days covered by its source:
-- an uncovered day stays unknown instead of becoming a fabricated zero.
create table public.bi_source_connectors (
 source text primary key check(source in ('hr','usage','support','finance','crm')),
 enabled boolean not null default false,
 covered_from date,
 updated_at timestamptz not null default now(),
 check(not enabled or covered_from is not null)
);
alter table public.bi_source_connectors enable row level security;
revoke all on public.bi_source_connectors from public, anon, authenticated;
grant all on public.bi_source_connectors to service_role;
insert into public.bi_source_connectors(source,enabled,covered_from) values
 ('hr',true,(now() at time zone 'utc')::date),
 ('usage',true,(now() at time zone 'utc')::date),
 ('support',true,(now() at time zone 'utc')::date),
 ('finance',true,(now() at time zone 'utc')::date),
 -- CRM tables ship with the CRM workstream; enable after its migrations are applied.
 ('crm',false,null);

-- Finance ledger fed by the Stripe webhook (invoice.paid for company seat subscriptions).
create table public.bi_finance_payments (
 stripe_invoice_id text primary key check(length(stripe_invoice_id) between 3 and 255),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 amount_cents bigint not null check(amount_cents >= 0 and amount_cents <= 9007199254740991),
 currency text not null check(currency ~ '^[a-z]{3}$'),
 paid_at timestamptz not null,
 recorded_at timestamptz not null default now()
);
create index bi_finance_payments_org_day_idx on public.bi_finance_payments(organization_id,paid_at);
alter table public.bi_finance_payments enable row level security;
revoke all on public.bi_finance_payments from public, anon, authenticated;
grant all on public.bi_finance_payments to service_role;

create table public.bi_refresh_runs (
 id bigint generated always as identity primary key,
 day date not null,
 status text not null check(status in ('succeeded','failed')),
 rows_written integer not null default 0,
 sources text[] not null default '{}',
 error text check(error is null or length(error) <= 500),
 started_at timestamptz not null,
 finished_at timestamptz not null default now()
);
create index bi_refresh_runs_day_idx on public.bi_refresh_runs(day desc,finished_at desc);
alter table public.bi_refresh_runs enable row level security;
revoke all on public.bi_refresh_runs from public, anon, authenticated;
grant all on public.bi_refresh_runs to service_role;

-- Daily producer. Idempotent (upsert on the composite key) and serialized per day
-- with a transaction-scoped advisory lock, so concurrent scheduler runs never
-- interleave. Flows (events, tickets, revenue) may be recomputed inside a short
-- correction window; snapshots describe current state and are written only for
-- the last completed UTC day.
create function public.bi_refresh_daily_metrics(p_day date) returns integer
language plpgsql security definer set search_path='' as $$
declare
 today date := (now() at time zone 'utc')::date;
 day_start timestamptz;
 day_end timestamptz;
 snapshot boolean;
 hr boolean; usage boolean; support boolean; finance boolean; crm boolean;
 written integer := 0;
 n integer;
 started timestamptz := clock_timestamp();
 used text[] := '{}';
begin
 if p_day is null or p_day >= today then raise exception 'BI_DAY_NOT_COMPLETE'; end if;
 if p_day < today - 3 then raise exception 'BI_DAY_OUTSIDE_REFRESH_WINDOW'; end if;
 perform pg_advisory_xact_lock(hashtext('garciloga_bi_refresh'), p_day - date '2000-01-01');
 day_start := p_day::timestamp at time zone 'utc';
 day_end := (p_day + 1)::timestamp at time zone 'utc';
 snapshot := p_day = today - 1;
 select
  coalesce(bool_or(source='hr' and enabled and covered_from<=p_day),false),
  coalesce(bool_or(source='usage' and enabled and covered_from<=p_day),false)
   and to_regclass('public.platform_usage_daily') is not null,
  coalesce(bool_or(source='support' and enabled and covered_from<=p_day),false)
   and to_regclass('public.support_tickets') is not null,
  coalesce(bool_or(source='finance' and enabled and covered_from<=p_day),false),
  coalesce(bool_or(source='crm' and enabled and covered_from<=p_day),false)
 into hr,usage,support,finance,crm from public.bi_source_connectors;

 -- Each metric is upserted directly (no temporary tables): one statement per source,
 -- planned only when its branch runs, so a missing source table cannot break the job.
 if hr and snapshot then
  used := used || 'hr'::text;
  insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
   select o.id,p_day,'overall','active_employees',count(m.user_id),now()
    from public.organizations o left join public.organization_memberships m on m.organization_id=o.id and m.active
    where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
 end if;

 if usage then
  used := used || 'usage'::text;
  insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
   select o.id,p_day,'overall','activity_events',coalesce(sum(u.visits+u.clicks),0),now()
    from public.organizations o left join (public.organization_memberships m join public.profiles p on p.id=m.user_id and p.status='active') on m.organization_id=o.id and m.active
    left join public.platform_usage_daily u on u.user_id=m.user_id and u.day=p_day
    where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
  if snapshot then
   insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
    select o.id,p_day,'overall','registered_users',count(m.user_id),now()
     from public.organizations o left join (public.organization_memberships m join public.profiles p on p.id=m.user_id and p.status='active') on m.organization_id=o.id and m.active
     where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
   -- Active users are a subset of registered members, so adoption never exceeds 100%.
   insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
    select o.id,p_day,'overall','daily_active_users',count(distinct u.user_id),now()
     from public.organizations o left join (public.organization_memberships m join public.profiles p on p.id=m.user_id and p.status='active') on m.organization_id=o.id and m.active
     left join public.platform_usage_daily u on u.user_id=m.user_id and u.day=p_day and u.visits+u.clicks>0
     where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
  end if;
 end if;

 if support then
  used := used || 'support'::text;
  insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
   select o.id,p_day,'overall','tickets_created',count(t.id),now()
    from public.organizations o left join public.organization_memberships m on m.organization_id=o.id and m.active
    left join public.support_tickets t on t.user_id=m.user_id and t.created_at>=day_start and t.created_at<day_end
    where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
  insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
   select o.id,p_day,'overall','tickets_resolved',count(t.id),now()
    from public.organizations o left join public.organization_memberships m on m.organization_id=o.id and m.active
    left join public.support_tickets t on t.user_id=m.user_id and t.resolved_at>=day_start and t.resolved_at<day_end
    where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
 end if;

 if finance then
  used := used || 'finance'::text;
  -- revenue_cents is MXN by contract; other currencies are never mixed in.
  insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
   select o.id,p_day,'overall','revenue_cents',coalesce(sum(f.amount_cents),0),now()
    from public.organizations o
    left join public.bi_finance_payments f on f.organization_id=o.id and f.currency='mxn'
     and f.paid_at>=day_start and f.paid_at<day_end
    where o.active group by o.id
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
  -- A missing source table leaves the metric unknown.
  if snapshot and to_regclass('public.company_seat_orders') is not null and to_regclass('public.organization_contracts') is not null then
   insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
    select o.id,p_day,'overall','paid_subscriptions',
     (select count(*) from public.company_seat_orders s where s.organization_id=o.id and s.status='active')
     +(select count(*) from public.organization_contracts c where c.organization_id=o.id and c.active and c.valid_until>=day_end),now()
     from public.organizations o where o.active
  on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at;
  get diagnostics n = row_count; written := written + n;
  end if;
 end if;

 -- Only the tenant CRM (crm_accounts.lifecycle) describes each organization's customers;
 -- the platform sales CRM in main has a different shape and is never read here.
 if crm and snapshot and exists(select 1 from information_schema.columns
   where table_schema='public' and table_name='crm_accounts' and column_name='lifecycle') then
  used := used || 'crm'::text;
  execute 'insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value,refreshed_at)
   select o.id,$1,''overall'',''active_customers'',count(a.id),now()
   from public.organizations o left join public.crm_accounts a on a.organization_id=o.id and a.lifecycle=''customer''
   where o.active group by o.id
   on conflict(organization_id,day,segment,metric) do update set value=excluded.value, refreshed_at=excluded.refreshed_at' using p_day;
  get diagnostics n = row_count; written := written + n;
 end if;

 insert into public.bi_refresh_runs(day,status,rows_written,sources,started_at)
  values(p_day,'succeeded',written,used,started);
 return written;
end;
$$;
revoke all on function public.bi_refresh_daily_metrics(date) from public, anon, authenticated;
grant execute on function public.bi_refresh_daily_metrics(date) to service_role;

-- Records failures from the scheduler (the failed refresh transaction rolls back its own log).
create function public.bi_record_refresh_failure(p_day date, p_error text) returns void
language sql security definer set search_path='' as $$
 insert into public.bi_refresh_runs(day,status,error,started_at)
 values(p_day,'failed',left(coalesce(p_error,'UNKNOWN'),500),now())
$$;
revoke all on function public.bi_record_refresh_failure(date,text) from public, anon, authenticated;
grant execute on function public.bi_record_refresh_failure(date,text) to service_role;

comment on table public.bi_daily_metrics_v1 is
 'BI-only org-total read model, one overall row per metric/day. Producer: bi_refresh_daily_metrics.';
comment on view public.organization_bi_daily_v1 is
 'Tenant-isolated invoker-security BI contract v1.';

commit;
