-- DISPOSABLE QA ONLY. Requires Prompt 01 (20261105090000). No production application.
begin;
create table public.talent_finance_projects (
  id uuid primary key, organization_id uuid not null, client_id uuid not null, vacancy_id uuid,
  version integer not null default 1 check(version > 0), state jsonb not null,
  quote_hash text not null, created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,client_id) references public.talent_clients(organization_id,id),
  foreign key(organization_id,vacancy_id) references public.talent_vacancies(organization_id,id),
  check(jsonb_typeof(state)='object'), check(state->>'status' in ('draft','sent','accepted','canceled'))
);
create table public.talent_finance_requests (
  organization_id uuid not null, request_id uuid not null, project_id uuid not null,
  fingerprint text not null, result_version integer not null, primary key(organization_id,request_id),
  foreign key(organization_id,project_id) references public.talent_finance_projects(organization_id,id)
);
-- A placement cannot produce success fees in multiple Talent contracts.
create unique index talent_finance_placement_once on public.talent_finance_projects(organization_id,(state->'evidence'->>'effective_start')) where state->'evidence'->>'effective_start' is not null;
create table public.talent_finance_audit (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  project_id uuid, actor_id uuid references auth.users(id), action text not null, version integer,
  request_id text not null, occurred_at timestamptz not null default now(),
  foreign key(organization_id,project_id) references public.talent_finance_projects(organization_id,id)
);
create index talent_finance_audit_org on public.talent_finance_audit(organization_id,occurred_at);
create table public.talent_finance_customers (
  organization_id uuid not null, client_id uuid not null, stripe_customer_id text not null unique,
  primary key(organization_id,client_id), unique(organization_id,stripe_customer_id),
  foreign key(organization_id,client_id) references public.talent_clients(organization_id,id)
);
create table public.talent_finance_invoices (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, project_id uuid not null,
  milestone text not null, net_cents bigint not null check(net_cents>=0), tax_cents bigint not null check(tax_cents>=0),
  stripe_customer_id text not null,
  stripe_invoice_id text unique, status text not null default 'reserved' check(status in ('reserved','draft','open','paid','void','uncollectible','review')),
  started_at timestamptz not null default now(), paid_cents bigint not null default 0 check(paid_cents>=0),
  refunded_cents bigint not null default 0 check(refunded_cents>=0), last_event_at bigint not null default 0,
  unique(organization_id,project_id,milestone), unique(organization_id,id),
  foreign key(organization_id,stripe_customer_id) references public.talent_finance_customers(organization_id,stripe_customer_id),
  foreign key(organization_id,project_id) references public.talent_finance_projects(organization_id,id)
);
create table public.talent_finance_subscriptions (
  organization_id uuid primary key references public.organizations(id), client_id uuid not null,
  plan text not null check(plan in ('desk','growth','scale')), channel text not null check(channel in ('enterprise','standalone')),
  interval text not null check(interval in ('month','year')), stripe_customer_id text not null unique,
  stripe_subscription_id text unique, status text not null default 'pending', price_id text not null,
  cancel_at_period_end boolean not null default false, current_period_end bigint, checkout_id text unique,
  started_at timestamptz not null default now(), integration_label text not null default ('talent_'||substr(md5(gen_random_uuid()::text),1,8)),
  risk_hold boolean not null default false,
  last_event_at bigint not null default 0,
  foreign key(organization_id,client_id) references public.talent_finance_customers(organization_id,client_id),
  foreign key(organization_id,stripe_customer_id) references public.talent_finance_customers(organization_id,stripe_customer_id)
);
create table public.talent_finance_receipts (
  stripe_invoice_id text primary key, organization_id uuid not null references public.organizations(id),
  project_id uuid, net_cents bigint not null, tax_cents bigint not null, gross_cents bigint not null,
  stripe_fee_cents bigint not null default 0, refunded_cents bigint not null default 0,
  refunded_net_cents bigint not null default 0, balance_id text unique,
  occurred_at timestamptz not null default now(),
  foreign key(organization_id,project_id) references public.talent_finance_projects(organization_id,id)
);
create table public.talent_finance_events (
  event_id text primary key, type text not null, organization_id uuid not null references public.organizations(id),
  object_id text not null, occurred_at timestamptz not null default now()
);
create table public.talent_finance_fiscal (
  organization_id uuid not null, client_id uuid not null, data jsonb not null,
  primary key(organization_id,client_id),
  foreign key(organization_id,client_id) references public.talent_clients(organization_id,id)
);
create table public.talent_finance_usage (
 organization_id uuid not null references public.organizations(id), period text not null,
 kind text not null check(kind in ('profiles','scorecards')), resource_id uuid not null,
 primary key(organization_id,period,kind,resource_id)
);
create table public.talent_finance_leases (
 event_id text primary key, event_type text not null, organization_id uuid references public.organizations(id),
 state text not null check(state in ('processing','processed','retry')), claim uuid not null,
 expires_at timestamptz not null, attempts integer not null default 1, last_error text
);

-- Authenticated users can only read their own finance rows. Writes only via server adapter.
do $$ declare t text; begin
 foreach t in array array['projects','requests','audit','customers','invoices','subscriptions','receipts','events','fiscal','usage','leases'] loop
  execute format('alter table public.talent_finance_%I enable row level security',t);
  execute format('revoke all on public.talent_finance_%I from public,anon,authenticated',t);
  execute format('grant select on public.talent_finance_%I to authenticated',t);
  execute format('grant select,insert,update on public.talent_finance_%I to service_role',t);
  execute format('create policy owner_read on public.talent_finance_%I for select to authenticated using(talent_private.has_role(organization_id,array[''owner'']))',t);
 end loop;
end $$;
revoke update on public.talent_finance_audit, public.talent_finance_requests, public.talent_finance_events from service_role;
create function public.talent_finance_claim_event_v1(p_event_id text,p_event_type text,p_claim uuid) returns text
language plpgsql security invoker set search_path='' as $$
declare l public.talent_finance_leases; begin
 insert into public.talent_finance_leases(event_id,event_type,state,claim,expires_at) values(p_event_id,p_event_type,'processing',p_claim,now()+interval '5 minutes') on conflict do nothing;
 if found then return 'claimed'; end if;
 select * into l from public.talent_finance_leases where event_id=p_event_id for update;
 if l.event_type<>p_event_type then raise exception 'EVENT_TYPE_CONFLICT'; end if;
 if l.state='processed' then return 'processed'; end if;
 if l.state='processing' and l.expires_at>now() then return 'busy'; end if;
 update public.talent_finance_leases set state='processing',claim=p_claim,expires_at=now()+interval '5 minutes',attempts=attempts+1,last_error=null where event_id=p_event_id;
 return 'claimed';
end $$;
create function public.talent_finance_finish_event_v1(p_event_id text,p_claim uuid,p_success boolean,p_error text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 update public.talent_finance_leases set state=case when p_success then 'processed' else 'retry' end,last_error=case when p_success then null else 'WEBHOOK_PROCESSING_FAILED' end
 where event_id=p_event_id and claim=p_claim and state='processing' and expires_at>now();
 return found;
end $$;
revoke all on function public.talent_finance_claim_event_v1(text,text,uuid),public.talent_finance_finish_event_v1(text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.talent_finance_claim_event_v1(text,text,uuid),public.talent_finance_finish_event_v1(text,uuid,boolean,text) to service_role;

-- Invoker, service-only: the API supplies the verified actor, never a request-body actor.
create function public.talent_finance_save_v1(p_org uuid,p_id uuid,p_client uuid,p_vacancy uuid,p_actor uuid,
 p_version integer,p_state jsonb,p_hash text,p_request uuid,p_fingerprint text,p_action text)
returns integer language plpgsql security invoker set search_path='' as $$
declare prior public.talent_finance_requests; v integer; begin
 if not exists(select 1 from talent_private.member_roles r join public.profiles p on p.id=r.user_id
  join public.organization_memberships m on m.organization_id=r.organization_id and m.user_id=r.user_id
  where r.organization_id=p_org and r.user_id=p_actor and r.role='owner' and r.active and p.status='active' and m.active)
  or (select count(*) from public.talent_feature_flags where organization_id=p_org and flag in ('talent.core','talent.billing') and enabled)<>2 then
  raise exception 'TALENT_FORBIDDEN'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||p_id::text,0));
 select * into prior from public.talent_finance_requests where organization_id=p_org and request_id=p_request;
 if found then
  if prior.fingerprint<>p_fingerprint or prior.project_id<>p_id then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  return prior.result_version;
 end if;
 if p_version=0 then
  insert into public.talent_finance_projects(id,organization_id,client_id,vacancy_id,state,quote_hash,created_by)
   values(p_id,p_org,p_client,p_vacancy,p_state,p_hash,p_actor); v:=1;
 else
  if p_action='cancel' and exists(select 1 from public.talent_finance_invoices where organization_id=p_org and project_id=p_id and status in ('reserved','draft','open','review')) then raise exception 'VOID_OUTSTANDING_INVOICES_FIRST'; end if;
  update public.talent_finance_projects set state=p_state,quote_hash=p_hash,version=version+1,updated_at=now()
   where id=p_id and organization_id=p_org and client_id=p_client and vacancy_id is not distinct from p_vacancy and version=p_version returning version into v;
  if not found then raise exception 'VERSION_CONFLICT'; end if;
 end if;
 insert into public.talent_finance_requests values(p_org,p_request,p_id,p_fingerprint,v);
 insert into public.talent_finance_audit(organization_id,project_id,actor_id,action,version,request_id) values(p_org,p_id,p_actor,p_action,v,p_request::text);
 return v;
end $$;
revoke all on function public.talent_finance_save_v1(uuid,uuid,uuid,uuid,uuid,integer,jsonb,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.talent_finance_save_v1(uuid,uuid,uuid,uuid,uuid,integer,jsonb,text,uuid,text,text) to service_role;

-- Receipt posting and event deduplication commit together; invoice ID prevents semantic duplicates.
create function public.talent_finance_invoice_event_v1(p_event text,p_type text,p_org uuid,p_invoice text,p_customer text,
 p_status text,p_paid bigint,p_net bigint,p_tax bigint,p_created bigint,p_subscription text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare i public.talent_finance_invoices; s public.talent_finance_subscriptions; pid uuid; begin
 if p_status not in ('draft','open','paid','void','uncollectible') or p_paid<0 or p_net<0 or p_tax<0 then raise exception 'INVALID_EVENT'; end if;
 select * into i from public.talent_finance_invoices where organization_id=p_org and stripe_invoice_id=p_invoice and stripe_customer_id=p_customer for update;
 if not found then
  select * into s from public.talent_finance_subscriptions where organization_id=p_org and stripe_customer_id=p_customer and stripe_subscription_id=p_subscription for update;
  if not found then raise exception 'UNMAPPED_STRIPE_OBJECT'; end if;
 else
  pid:=i.project_id;
  if i.net_cents<>p_net or i.tax_cents<>p_tax then raise exception 'INVOICE_AMOUNT_MISMATCH'; end if;
 end if;
 insert into public.talent_finance_events(event_id,type,organization_id,object_id) values(p_event,p_type,p_org,p_invoice) on conflict do nothing;
 if not found then return false; end if;
 if pid is not null then
  update public.talent_finance_invoices set status=p_status,paid_cents=p_paid,last_event_at=p_created
   where id=i.id and last_event_at<=p_created and (status<>'paid' or p_status='paid');
 end if;
 if p_status='paid' then
  if p_paid<>p_net+p_tax then raise exception 'PARTIAL_OR_CREDITED_INVOICE_REVIEW'; end if;
  insert into public.talent_finance_receipts(stripe_invoice_id,organization_id,project_id,net_cents,tax_cents,gross_cents)
   values(p_invoice,p_org,pid,p_net,p_tax,p_paid) on conflict do nothing;
 end if;
 insert into public.talent_finance_audit(organization_id,project_id,action,request_id) values(p_org,pid,p_type,p_event);
 return true;
end $$;
revoke all on function public.talent_finance_invoice_event_v1(text,text,uuid,text,text,text,bigint,bigint,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.talent_finance_invoice_event_v1(text,text,uuid,text,text,text,bigint,bigint,bigint,bigint,text) to service_role;
create function public.talent_finance_reserve_invoice_v1(p_org uuid,p_project uuid,p_milestone text,p_net bigint,p_tax bigint,p_customer text,p_version integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.talent_finance_projects; i uuid; begin
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||p_project::text,0));
 select * into p from public.talent_finance_projects where organization_id=p_org and id=p_project;
 if not found or p.version<>p_version or p.state->>'status'<>'accepted' or p.state->'contract' is null then raise exception 'ACCEPTED_CONTRACT_REQUIRED'; end if;
 if not exists(select 1 from public.talent_finance_customers where organization_id=p_org and client_id=p.client_id and stripe_customer_id=p_customer) then raise exception 'CUSTOMER_MISMATCH'; end if;
 insert into public.talent_finance_invoices(organization_id,project_id,milestone,net_cents,tax_cents,stripe_customer_id)
 values(p_org,p_project,p_milestone,p_net,p_tax,p_customer) on conflict(organization_id,project_id,milestone) do nothing;
 select id into i from public.talent_finance_invoices where organization_id=p_org and project_id=p_project and milestone=p_milestone;
 return i;
end $$;
revoke all on function public.talent_finance_reserve_invoice_v1(uuid,uuid,text,bigint,bigint,text,integer) from public,anon,authenticated;
grant execute on function public.talent_finance_reserve_invoice_v1(uuid,uuid,text,bigint,bigint,text,integer) to service_role;
-- Paid Talent entitlements are independent of education plans. No automatic overage charges.
create function talent_private.finance_limit(p_org uuid,p_kind text) returns integer
language plpgsql stable security definer set search_path='' as $$
declare s public.talent_finance_subscriptions; cap integer; begin
 select * into s from public.talent_finance_subscriptions where organization_id=p_org;
 if not found then return null; end if; -- Foundation/manual project workflow has no SaaS subscription.
 if s.status<>'active' or s.risk_hold or s.current_period_end is null or s.current_period_end<extract(epoch from now()) then raise exception 'TALENT_PAID_SUBSCRIPTION_REQUIRED'; end if;
 cap:=case p_kind when 'users' then case s.plan when 'desk' then 2 when 'growth' then 6 else 20 end
 when 'vacancies' then case s.plan when 'desk' then 2 when 'growth' then 8 else 30 end
 when 'profiles' then case s.plan when 'desk' then 100 when 'growth' then 500 else 2000 end
 when 'scorecards' then case s.plan when 'desk' then 10 when 'growth' then 40 else 150 end end;
 if cap is null then raise exception 'INVALID_QUOTA'; end if; return cap;
end $$;
revoke all on function talent_private.finance_limit(uuid,text) from public,anon,authenticated;
grant execute on function talent_private.finance_limit(uuid,text) to service_role;

create function talent_private.finance_capacity_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare cap integer; used integer; begin
 perform pg_advisory_xact_lock(hashtextextended(new.organization_id::text||'talent-capacity',0));
 if tg_table_name='talent_vacancies' then
  if new.status<>'open' then return new; end if;
  cap:=talent_private.finance_limit(new.organization_id,'vacancies');
  select count(*) into used from public.talent_vacancies where organization_id=new.organization_id and status='open' and id<>new.id;
 else
  if not new.active then return new; end if;
  cap:=talent_private.finance_limit(new.organization_id,'users');
  select count(*) into used from talent_private.member_roles where organization_id=new.organization_id and active and user_id<>new.user_id;
 end if;
 if cap is not null and used>=cap then raise exception 'TALENT_CAPACITY_EXCEEDED'; end if;
 return new;
end $$;
revoke all on function talent_private.finance_capacity_guard() from public,anon,authenticated;
create trigger talent_finance_vacancy_capacity before insert or update of status on public.talent_vacancies for each row execute function talent_private.finance_capacity_guard();
create trigger talent_finance_user_capacity before insert or update of active on talent_private.member_roles for each row execute function talent_private.finance_capacity_guard();

create function public.talent_finance_consume_v1(p_org uuid,p_kind text,p_resource uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare cap integer; used integer; v_period text:=to_char(now() at time zone 'UTC','YYYY-MM'); begin
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||'talent-capacity',0));
 cap:=talent_private.finance_limit(p_org,p_kind);
 if cap is null then raise exception 'TALENT_PAID_SUBSCRIPTION_REQUIRED'; end if;
 if exists(select 1 from public.talent_finance_usage where organization_id=p_org and kind=p_kind and resource_id=p_resource and talent_finance_usage.period=v_period) then return false; end if;
 select count(*) into used from public.talent_finance_usage where organization_id=p_org and kind=p_kind and talent_finance_usage.period=v_period;
 if used>=cap then raise exception 'TALENT_CAPACITY_EXCEEDED'; end if;
 insert into public.talent_finance_usage values(p_org,v_period,p_kind,p_resource); return true;
end $$;
revoke all on function public.talent_finance_consume_v1(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.talent_finance_consume_v1(uuid,text,uuid) to service_role;
create function talent_private.finance_usage_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.talent_finance_subscriptions where organization_id=new.organization_id) then return new; end if;
 if tg_table_name='talent_candidates' then perform public.talent_finance_consume_v1(new.organization_id,'profiles',new.id);
 else perform public.talent_finance_consume_v1(new.organization_id,'scorecards',new.application_id); end if;
 return new;
end $$;
revoke all on function talent_private.finance_usage_guard() from public,anon,authenticated;
create trigger talent_finance_profile_usage before insert or update on public.talent_candidates for each row execute function talent_private.finance_usage_guard();
create trigger talent_finance_scorecard_usage before insert or update on public.talent_assessments for each row execute function talent_private.finance_usage_guard();
-- Mutation audit is atomic with operational tables; deliberately excludes fiscal/customer PII.
create function talent_private.finance_mutation_audit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare row_data jsonb:=to_jsonb(new); begin
 insert into public.talent_finance_audit(organization_id,project_id,actor_id,action,request_id)
 values((row_data->>'organization_id')::uuid,nullif(row_data->>'project_id','')::uuid,auth.uid(),tg_table_name||'.'||lower(tg_op),gen_random_uuid()::text);
 return new;
end $$;
revoke all on function talent_private.finance_mutation_audit() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['customers','invoices','subscriptions','receipts','fiscal','usage'] loop
 execute format('create trigger finance_mutation_audit after insert or update on public.talent_finance_%I for each row execute function talent_private.finance_mutation_audit()',t);
 end loop;
end $$;
commit;
