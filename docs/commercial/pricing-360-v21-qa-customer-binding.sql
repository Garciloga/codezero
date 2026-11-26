-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
-- Unique provider-customer ownership and serialized privileged binding; no grants.
begin;
create table public.commercial_pricing_v21_qa_customer_bindings (
 organization_id uuid primary key references public.organizations(id),
 stripe_customer_id text not null unique check(stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 created_by uuid not null,
 created_at timestamptz not null default now(),
 livemode boolean not null default false check(not livemode),
 grants_entitlements boolean not null default false check(not grants_entitlements),
 foreign key(organization_id,created_by) references public.organization_memberships(organization_id,user_id)
);
alter table public.commercial_pricing_v21_qa_customer_bindings enable row level security;
revoke all on public.commercial_pricing_v21_qa_customer_bindings from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_customer_bindings to service_role;
create function codezero_private.pricing_v21_qa_bind_customer(p_org uuid,p_actor uuid,p_customer text)
returns text language plpgsql security invoker set search_path='' as $$
declare existing text;
begin
 if p_org is null or p_actor is null or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$' then raise exception 'QA_INVALID_CUSTOMER' using errcode='22023'; end if;
 -- Lock organization to serialize bindings within a tenant; unique customer index arbitrates between tenants.
 perform 1 from public.organizations where id=p_org for update;
 if not found then raise exception 'QA_ORGANIZATION_MISSING' using errcode='22023'; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin')) then raise exception 'QA_ACTOR_NOT_AUTHORIZED' using errcode='42501'; end if;
 if exists(select 1 from public.platform_internal_organizations i where i.organization_id=p_org and i.enabled) then raise exception 'QA_INTERNAL_POLICY_PRESERVED' using errcode='22023'; end if;
 if exists(select 1 from public.organization_contracts c where c.organization_id=p_org and c.active and c.valid_until>now()) or exists(select 1 from public.company_seat_orders c where c.organization_id=p_org or c.free_organization_id=p_org) then raise exception 'QA_LEGACY_CONTRACT_PRESENT' using errcode='22023'; end if;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id<>p_org and q.stripe_customer_id=p_customer) then raise exception 'QA_CUSTOMER_TENANT_CONFLICT' using errcode='22023'; end if;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=p_org and q.stripe_customer_id<>p_customer) then raise exception 'QA_CUSTOMER_ROTATION_REVIEW' using errcode='22023'; end if;
 select stripe_customer_id into existing from public.commercial_pricing_v21_qa_customer_bindings where organization_id=p_org;
 if found then
  if existing=p_customer then return 'already_bound'; end if;
  raise exception 'QA_CUSTOMER_ROTATION_REVIEW' using errcode='22023';
 end if;
 begin
 insert into public.commercial_pricing_v21_qa_customer_bindings(organization_id,stripe_customer_id,created_by) values(p_org,p_customer,p_actor);
 exception when unique_violation then raise exception 'QA_CUSTOMER_TENANT_CONFLICT' using errcode='22023'; end;
 return 'bound';
end $$;
revoke all on function codezero_private.pricing_v21_qa_bind_customer(uuid,uuid,text) from public,anon,authenticated,service_role;
-- Strict new reconciliation entry point; historical synthetic fixture core remains unavailable to app roles.
create function codezero_private.pricing_v21_qa_reconcile_customer_bound(
 p_order uuid,p_org uuid,p_event text,p_invoice text,p_customer text,p_price text,p_session text,p_subscription text,p_seats integer,p_unit integer,p_tax bigint,p_paid bigint,p_start timestamptz,p_end timestamptz
) returns text language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings b where b.organization_id=p_org and b.stripe_customer_id=p_customer and not b.livemode and not b.grants_entitlements) then raise exception 'QA_CUSTOMER_BINDING_REQUIRED' using errcode='22023'; end if;
 return codezero_private.pricing_v21_qa_reconcile_bound_initial(p_order,p_org,p_event,p_invoice,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end);
end $$;
revoke all on function codezero_private.pricing_v21_qa_reconcile_customer_bound(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role;
commit;