-- Paid custom contract delivery for verified existing and reserved new tenants.
-- Never create a broad legacy plan.
begin;
alter table public.custom_commercial_offer_orders add column if not exists new_tenant boolean not null default false;
alter table public.organization_contracts drop constraint if exists organization_contracts_plan_name_check;
alter table public.organization_contracts add constraint organization_contracts_plan_name_check
 check(plan_name in ('starter','pro','enterprise','empresa_free','core','workforce','growth','complete','custom_modular'));
insert into public.commercial_plan_catalog(plan_key,audience,label,inherits,review_modes,included_360_cycles_per_year,
 proposed_annual_monthly_mxn,proposed_monthly_mxn,min_seats,status)
values('custom_modular','company','Contrato personalizado',null,'{}',0,0,0,1,'approved_not_billable')
on conflict(plan_key) do nothing;

create table public.custom_commercial_offer_deliveries (
 offer_id uuid primary key references public.custom_commercial_offer_orders(offer_id),
 organization_id uuid not null unique references public.organizations(id),
 stripe_subscription_id text not null unique,
 stripe_invoice_id text not null references public.custom_commercial_offer_receipts(stripe_invoice_id),
 certification_version text not null,
 module_keys text[] not null,
 entitlement_keys text[] not null,
 seats integer not null check(seats between 1 and 100000),
 paid_until timestamptz not null,
 state text not null check(state in ('active','revoked')),
 updated_at timestamptz not null default now()
);
alter table public.custom_commercial_offer_deliveries enable row level security;
revoke all on public.custom_commercial_offer_deliveries from public,anon,authenticated;
grant select on public.custom_commercial_offer_deliveries to service_role;

-- All rights derive from the persisted receipt and certified canonical catalog.
-- A failure rolls back contract, module items, assignments and delivery together.
create function public.custom_offer_fulfill_paid(p_offer uuid,p_invoice text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.custom_commercial_offer_orders; q public.custom_commercial_offers;
 r public.custom_commercial_offer_receipts; c public.custom_commercial_offer_certifications;
 d public.custom_commercial_offer_deliveries; k public.organization_contracts;
 selected text[]; rights text[]; module_count integer; member_count integer; m record; e record;
 tenant_active boolean; first_activation boolean; responsible public.profiles;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 if not found or o.state not in ('paid','past_due') or o.stripe_subscription_id is null
  or o.stripe_customer_id is null then raise exception 'CUSTOM_DELIVERY_ORDER_INVALID';end if;
 select * into r from public.custom_commercial_offer_receipts where stripe_invoice_id=p_invoice and offer_id=p_offer for update;
 if not found or r.stripe_subscription_id is distinct from o.stripe_subscription_id
  or r.stripe_customer_id is distinct from o.stripe_customer_id or r.stripe_event_created is null
  then raise exception 'CUSTOM_DELIVERY_RECEIPT_INVALID';end if;
 select * into d from public.custom_commercial_offer_deliveries where offer_id=p_offer for update;
 if found then
  if d.organization_id<>o.organization_id or d.stripe_subscription_id<>o.stripe_subscription_id
    or d.state<>'active' then raise exception 'CUSTOM_DELIVERY_BINDING_INVALID';end if;
  if r.fulfillment_status='fulfilled' then return 'duplicate';end if;
  if r.paid_until<d.paid_until then
   update public.custom_commercial_offer_receipts set fulfillment_status='fulfilled' where stripe_invoice_id=p_invoice;
   return 'stale';
  end if;
 end if;
 if r.paid_until<=now() then raise exception 'CUSTOM_DELIVERY_TERM_EXPIRED';end if;
 select * into q from public.custom_commercial_offers where id=p_offer;
 select * into c from public.custom_commercial_offer_certifications where offer_id=p_offer for share;
 if q.id is null or c.offer_id is null or c.revoked_at is not null or c.certified_by<>q.owner_id
  or not codezero_private.custom_offer_owner(c.certified_by) then raise exception 'CUSTOM_DELIVERY_UNCERTIFIED';end if;
 selected:=q.core_modules||q.extra_modules;
 if cardinality(selected)<>cardinality(c.module_keys) or not(selected @> c.module_keys and selected <@ c.module_keys)
  or cardinality(selected)<>(select count(distinct x) from unnest(selected) x)
  then raise exception 'CUSTOM_DELIVERY_SCOPE_MISMATCH';end if;
 select active into tenant_active from public.organizations where id=o.organization_id for update;
 if not found or exists(select 1 from public.platform_internal_organizations where organization_id=o.organization_id and enabled)
 then raise exception 'CUSTOM_DELIVERY_TENANT_INVALID';end if;
 first_activation:=o.new_tenant and d.offer_id is null;
 if first_activation then
  select * into responsible from public.profiles where id=o.requester_id and status='active' and role<>'owner';
  if tenant_active or responsible.id is null or
   codezero_private.company_verified_email(o.requester_id) is distinct from q.recipient_email
   or not exists(select 1 from public.custom_commercial_offer_claims where offer_id=p_offer and claimant_id=o.requester_id)
   or exists(select 1 from public.organization_memberships where organization_id=o.organization_id)
   or exists(select 1 from public.organization_contracts where organization_id=o.organization_id)
  then raise exception 'CUSTOM_DELIVERY_NEW_TENANT_INVALID';end if;
 else
  if not tenant_active or not exists(select 1 from public.organization_memberships where organization_id=o.organization_id
   and user_id=o.requester_id and role='owner' and active)
  then raise exception 'CUSTOM_DELIVERY_TENANT_INVALID';end if;
 end if;
 select count(*) into module_count from public.custom_commercial_offer_module_mappings where offer_id=p_offer;
 if module_count<>cardinality(selected) or exists(
  select 1 from public.custom_commercial_offer_module_mappings x
  left join public.commercial_modules cm on cm.key=x.catalog_key
  where x.offer_id=p_offer and (not(x.module_key=any(selected)) or x.certification_version<>c.version
   or (x.mapping_kind='entitlement' and (cm.key is null or not cm.active or cm.product<>'company' or cm.kind<>'module'
    or cardinality(cm.entitlement_keys)<>cardinality(x.entitlement_keys)
    or not(cm.entitlement_keys @> x.entitlement_keys and cm.entitlement_keys <@ x.entitlement_keys))))
  then raise exception 'CUSTOM_DELIVERY_MAPPING_INVALID';end if;
 select coalesce(array_agg(distinct x.k order by x.k),'{}') into rights
 from public.custom_commercial_offer_module_mappings mm cross join lateral unnest(mm.entitlement_keys) x(k)
 where mm.offer_id=p_offer;
 if cardinality(rights)<>(select count(*) from public.custom_commercial_offer_module_mappings mm
  cross join lateral unnest(mm.entitlement_keys) x(k) where mm.offer_id=p_offer)
 then raise exception 'CUSTOM_DELIVERY_DUPLICATE_RIGHTS';end if;
 if d.offer_id is not null and (d.certification_version<>c.version or d.seats<>q.seats
  or not(d.entitlement_keys @> rights and d.entitlement_keys <@ rights)) then raise exception 'CUSTOM_DELIVERY_SCOPE_CHANGED';end if;
 -- Never inherit public-plan rights or overwrite existing subscriptions.
 if cardinality(public.commercial_plan_effective_entitlements('custom_modular'))<>0
  then raise exception 'CUSTOM_DELIVERY_UNEXPECTED_PLAN_RIGHTS';end if;
 select * into k from public.organization_contracts where organization_id=o.organization_id for update;
 if k.organization_id is not null and (k.reference<>o.stripe_subscription_id or k.plan_name<>'custom_modular')
  then raise exception 'CUSTOM_DELIVERY_CONTRACT_COLLISION';end if;
 if exists(select 1 from public.organization_module_subscriptions s
   where s.organization_id=o.organization_id and s.status not in ('canceled','expired','unpaid','incomplete_expired')
   and (s.source<>'contract' or s.stripe_subscription_id is distinct from o.stripe_subscription_id))
  then raise exception 'CUSTOM_DELIVERY_LEGACY_SUBSCRIPTION';end if;
 if exists(select 1 from public.organization_module_entitlements ent where ent.organization_id=o.organization_id
  and ent.active and ent.valid_until>now() and
  (not(ent.entitlement_key=any(rights)) or exists(select 1 from unnest(ent.sources) source where position(':' in source)=0)))
  then raise exception 'CUSTOM_DELIVERY_LEGACY_RIGHTS_REVIEW';end if;
 member_count:=public.company_seat_usage(o.organization_id);
 if member_count+case when first_activation then 1 else 0 end>q.seats then raise exception 'CUSTOM_DELIVERY_CAPACITY_EXCEEDED';end if;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 values(o.organization_id,o.stripe_subscription_id,q.seats,'custom_modular',r.paid_until,true,q.owner_id)
 on conflict(organization_id) do update set valid_until=greatest(public.organization_contracts.valid_until,excluded.valid_until),
  seat_limit=excluded.seat_limit,active=true,updated_at=now();
 if first_activation then
  update public.organizations set active=true where id=o.organization_id and not active;
  if not found then raise exception 'CUSTOM_DELIVERY_NEW_TENANT_ACTIVATION_FAILED';end if;
  insert into public.organization_memberships(organization_id,user_id,display_name,role)
  values(o.organization_id,o.requester_id,coalesce(nullif(responsible.full_name,''),'Responsable'),'owner');
  perform public.rebuild_organization_access(o.organization_id);
 end if;
 for m in select mm.catalog_key from public.custom_commercial_offer_module_mappings mm
  where mm.offer_id=p_offer and mm.mapping_kind='entitlement' loop
  insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,
   stripe_customer_id,stripe_subscription_id,stripe_price_id,currency,current_period_end,livemode,last_event_created)
  values(o.organization_id,m.catalog_key,'contract','active',q.seats,o.stripe_customer_id,o.stripe_subscription_id,
   o.stripe_price_id,'mxn',r.paid_until,true,r.stripe_event_created)
  on conflict(organization_id,module_key,source) do update set status='active',quantity=excluded.quantity,
   current_period_end=greatest(public.organization_module_subscriptions.current_period_end,excluded.current_period_end),
   last_event_created=greatest(public.organization_module_subscriptions.last_event_created,excluded.last_event_created),
   updated_at=now()
  where public.organization_module_subscriptions.stripe_subscription_id=excluded.stripe_subscription_id;
  if not found then raise exception 'CUSTOM_DELIVERY_MODULE_COLLISION';end if;
 end loop;
 perform public.commercial_recompute_entitlements(o.organization_id,'stripe:'||r.stripe_event_id);
 -- Read back exact paid rights and assign current members only where seats are required.
 if exists(select 1 from unnest(rights) v(k) where not exists(
  select 1 from public.organization_module_entitlements ent where ent.organization_id=o.organization_id
    and ent.entitlement_key=v.k and ent.active and ent.valid_until>=r.paid_until and ent.seat_limit in (0,q.seats)))
  then raise exception 'CUSTOM_DELIVERY_ENTITLEMENT_MISSING';end if;
 if exists(select 1 from public.organization_module_entitlements ent where ent.organization_id=o.organization_id
  and ent.active and ent.valid_until>now() and not(ent.entitlement_key=any(rights)))
  then raise exception 'CUSTOM_DELIVERY_EXCESS_RIGHTS';end if;
 for e in select entitlement_key from public.organization_module_entitlements where organization_id=o.organization_id
   and active and entitlement_key=any(rights) and seat_limit>0 loop
  insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by)
  select o.organization_id,e.entitlement_key,mem.user_id,o.requester_id
   from public.organization_memberships mem join public.profiles p on p.id=mem.user_id and p.status='active'
   where mem.organization_id=o.organization_id and mem.active
  on conflict do nothing;
  if (select count(*) from public.organization_module_seats where organization_id=o.organization_id and entitlement_key=e.entitlement_key)>q.seats
   then raise exception 'CUSTOM_DELIVERY_ASSIGNMENT_LIMIT';end if;
 end loop;
 insert into public.custom_commercial_offer_deliveries(offer_id,organization_id,stripe_subscription_id,stripe_invoice_id,
  certification_version,module_keys,entitlement_keys,seats,paid_until,state)
 values(p_offer,o.organization_id,o.stripe_subscription_id,p_invoice,c.version,selected,rights,q.seats,r.paid_until,'active')
 on conflict(offer_id) do update set stripe_invoice_id=excluded.stripe_invoice_id,paid_until=excluded.paid_until,updated_at=now();
 update public.custom_commercial_offer_receipts set fulfillment_status='fulfilled' where stripe_invoice_id=p_invoice;
 insert into public.commercial_audit_log(organization_id,actor,action,subject,after)
 values(o.organization_id,'stripe:'||r.stripe_event_id,'custom_contract_delivered',p_offer::text,
  jsonb_build_object('seats',q.seats,'modules',selected,'paid_until',r.paid_until));
 return 'fulfilled';
end $$;
revoke all on function public.custom_offer_fulfill_paid(uuid,text) from public,anon,authenticated;
grant execute on function public.custom_offer_fulfill_paid(uuid,text) to service_role;
commit;
