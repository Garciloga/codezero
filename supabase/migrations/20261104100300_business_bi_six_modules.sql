-- Business Intelligence V1: tenant-scoped operational records. No Stripe integration.
-- Every new public table has explicit RLS and minimum required grants.
create table public.business_bi_quality_reviews (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 task_id uuid not null,
 result text not null check (result in ('passed','needs_improvement','not_assessed')),
 notes text not null check (length(notes) between 5 and 4000),
 reviewer_id uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 foreign key (task_id,organization_id) references public.business_ops_tasks(id,organization_id)
);
create index business_bi_quality_org_idx on public.business_bi_quality_reviews(organization_id,created_at desc);

create table public.business_bi_customer_observations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 client_ref text not null check(length(trim(client_ref)) between 2 and 160),
 status text not null check(status in ('unknown','stable','attention','critical')),
 evidence_note text not null check(length(trim(evidence_note)) between 5 and 4000),
 recorded_by uuid not null default auth.uid(),
 created_at timestamptz not null default now()
);
create index business_bi_customer_org_idx on public.business_bi_customer_observations(organization_id,client_ref,created_at desc);

create table public.business_bi_talent_opportunities (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check(length(trim(title)) between 3 and 160),
 position_key text check(position_key ~ '^[a-z0-9_-]{2,64}$'),
 required_skills text[] not null default '{}' check(cardinality(required_skills)<=20),
 description text not null default '' check(length(description)<=4000),
 status text not null default 'open' check(status in ('open','closed')),
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 unique(id,organization_id)
);
create index business_bi_talent_org_idx on public.business_bi_talent_opportunities(organization_id,status,created_at desc);

create table public.business_bi_talent_interests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 opportunity_id uuid not null,
 user_id uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 unique(opportunity_id,user_id),
 foreign key (opportunity_id,organization_id) references public.business_bi_talent_opportunities(id,organization_id) on delete cascade
);
create index business_bi_talent_interest_org_idx on public.business_bi_talent_interests(organization_id,opportunity_id);

create table public.business_bi_voice_feedback (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 body text not null check(length(trim(body)) between 10 and 4000),
 share_with_lead boolean not null default false,
 author_id uuid not null default auth.uid(),
 created_at timestamptz not null default now()
);
create index business_bi_voice_org_idx on public.business_bi_voice_feedback(organization_id,created_at desc);

create table public.business_bi_service_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 category text not null check(category in ('process','training','integration','other')),
 title text not null check(length(trim(title)) between 3 and 160),
 details text not null check(length(trim(details)) between 10 and 4000),
 status text not null default 'submitted' check(status in ('submitted','in_progress','resolved')),
 requester_id uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index business_bi_services_org_idx on public.business_bi_service_requests(organization_id,status,created_at desc);

alter table public.business_bi_quality_reviews enable row level security;
alter table public.business_bi_customer_observations enable row level security;
alter table public.business_bi_talent_opportunities enable row level security;
alter table public.business_bi_talent_interests enable row level security;
alter table public.business_bi_voice_feedback enable row level security;
alter table public.business_bi_service_requests enable row level security;

create policy business_bi_quality_read on public.business_bi_quality_reviews
 for select to authenticated using(public.business_ops_is_lead(organization_id));
create policy business_bi_quality_insert on public.business_bi_quality_reviews
 for insert to authenticated with check(public.business_ops_is_lead(organization_id) and reviewer_id=(select auth.uid()));

create policy business_bi_customers_read on public.business_bi_customer_observations
 for select to authenticated using(public.business_ops_is_lead(organization_id));
create policy business_bi_customers_insert on public.business_bi_customer_observations
 for insert to authenticated with check(public.business_ops_is_lead(organization_id) and recorded_by=(select auth.uid()));

create policy business_bi_talent_read on public.business_bi_talent_opportunities
 for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy business_bi_talent_insert on public.business_bi_talent_opportunities
 for insert to authenticated with check(public.business_ops_is_lead(organization_id) and created_by=(select auth.uid()));
create policy business_bi_talent_close on public.business_bi_talent_opportunities
 for update to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));

create policy business_bi_interest_read on public.business_bi_talent_interests
 for select to authenticated using(public.business_ops_is_lead(organization_id) or
 (user_id=(select auth.uid()) and public.business_ops_role(organization_id) is not null));
create policy business_bi_interest_insert on public.business_bi_talent_interests
 for insert to authenticated with check(user_id=(select auth.uid()) and public.business_ops_role(organization_id) is not null
 and exists(select 1 from public.business_bi_talent_opportunities o where o.id=opportunity_id and o.organization_id=business_bi_talent_interests.organization_id and o.status='open'));

create policy business_bi_voice_read on public.business_bi_voice_feedback
 for select to authenticated using(public.business_ops_role(organization_id) is not null and
 (author_id=(select auth.uid()) or (share_with_lead and public.business_ops_is_lead(organization_id))));
create policy business_bi_voice_insert on public.business_bi_voice_feedback
 for insert to authenticated with check(author_id=(select auth.uid()) and public.business_ops_role(organization_id) is not null);

create policy business_bi_service_read on public.business_bi_service_requests
 for select to authenticated using(public.business_ops_role(organization_id) is not null and
 (requester_id=(select auth.uid()) or public.business_ops_is_lead(organization_id)));
create policy business_bi_service_insert on public.business_bi_service_requests
 for insert to authenticated with check(requester_id=(select auth.uid()) and public.business_ops_role(organization_id) is not null);
create policy business_bi_service_update on public.business_bi_service_requests
 for update to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));

revoke all on
 public.business_bi_quality_reviews,public.business_bi_customer_observations,
 public.business_bi_talent_opportunities,public.business_bi_talent_interests,
 public.business_bi_voice_feedback,public.business_bi_service_requests
from public,anon,authenticated;
grant select,insert on public.business_bi_quality_reviews,public.business_bi_customer_observations,
 public.business_bi_talent_interests,public.business_bi_voice_feedback to authenticated;
grant select,insert on public.business_bi_talent_opportunities to authenticated;
grant update(status) on public.business_bi_talent_opportunities to authenticated;
grant select,insert on public.business_bi_service_requests to authenticated;
grant update(status) on public.business_bi_service_requests to authenticated;
grant all on public.business_bi_quality_reviews,public.business_bi_customer_observations,
 public.business_bi_talent_opportunities,public.business_bi_talent_interests,
 public.business_bi_voice_feedback,public.business_bi_service_requests to service_role;
