-- Contract-scoped rights; existing organizations and internal owner keep
-- their previous access path. No retroactive deletion of legacy grants.
begin;
create function codezero_private.custom_contract_managed(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_contracts k where k.organization_id=p_org and k.plan_name='custom_modular')
 or exists(select 1 from public.custom_commercial_offer_deliveries d where d.organization_id=p_org)
 or exists(select 1 from public.custom_commercial_offer_orders o where o.organization_id=p_org and o.new_tenant)
$$;
revoke all on function codezero_private.custom_contract_managed(uuid) from public,anon,authenticated;
-- Preserve the existing Enterprise Live seat grants and the verified owner
-- exception (definitions checked read-only in both QA and production).
create or replace function codezero_private.org_module_access(p_org uuid,p_user uuid,p_entitlement text)
returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.commercial_member(p_org,p_user) and (
  codezero_private.enterprise_internal_org(p_org)
  or case when codezero_private.custom_contract_managed(p_org) then
   codezero_private.company_member_access_allowed(p_org,p_user)
   and exists(select 1 from public.custom_commercial_offer_deliveries d
    join public.organization_contracts k on k.organization_id=d.organization_id and k.reference=d.stripe_subscription_id
    join public.custom_commercial_offer_orders o on o.offer_id=d.offer_id
    join public.organization_module_entitlements e on e.organization_id=d.organization_id and e.entitlement_key=p_entitlement
    where d.organization_id=p_org and d.state='active' and d.paid_until>now()
     and k.plan_name='custom_modular' and k.active and k.valid_until>now() and o.state in ('paid','past_due')
     and p_entitlement=any(d.entitlement_keys) and e.active and e.valid_until>now()
     and (e.seat_limit=0 or exists(select 1 from public.organization_module_seats s
       where s.organization_id=p_org and s.entitlement_key=p_entitlement and s.user_id=p_user)))
  else (
   exists(select 1 from public.organization_module_entitlements e
    where e.organization_id=p_org and e.entitlement_key=p_entitlement and e.active and e.valid_until>now()
    and (e.seat_limit=0 or exists(select 1 from public.organization_module_seats s
      where s.organization_id=p_org and s.entitlement_key=p_entitlement and s.user_id=p_user)))
   or exists(select 1 from public.enterprise_live_license_grants g
    join public.enterprise_live_license_seats s
     on s.order_id=g.order_id and s.organization_id=g.organization_id
      and s.entitlement_key=g.entitlement_key and s.user_id=p_user
    where g.organization_id=p_org and g.entitlement_key=p_entitlement
     and g.status='active' and g.paid_until>now())
  ) end
 )
$$;
-- Dedicated contract candidate; the operational release registry remains
-- independent. Never infer that a catalog row is a verified module.
insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,catalog_version)
 values('time_off','company','module','custom-commercial-offer-v1',false,array['time_off'],'custom-contract-v1')
 on conflict(key) do nothing;
-- Leave-only companies use the employee registry without granting attendance.
-- Return only the signed-in actor's context, never other employees.
create function public.custom_workforce_context(p_org uuid,p_module text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); r text; employee uuid;
begin
 if actor is null or p_module is null or p_module not in ('time_off','time_tracking') then return null;end if;
 if not codezero_private.commercial_member(p_org,actor) then return null;end if;
 if not codezero_private.custom_contract_managed(p_org) or codezero_private.platform_internal_org(p_org) then return null;end if;
 if not codezero_private.company_member_access_allowed(p_org,actor)
  or not codezero_private.org_module_access(p_org,actor,p_module) then
  return jsonb_build_object('managed',true,'role',null,'employee_id',null);
 end if;
 select role into r from public.organization_memberships where organization_id=p_org and user_id=actor and active;
 select id into employee from public.tt_employees where organization_id=p_org and user_id=actor and active;
 return jsonb_build_object('managed',true,'role',r,'employee_id',employee);
end $$;
revoke all on function public.custom_workforce_context(uuid,text) from public,anon;
grant execute on function public.custom_workforce_context(uuid,text) to authenticated;

-- Preserve the production Performance admin guard, including departure and
-- entitlement checks. The canonical access helper now isolates custom rights.
create or replace function codezero_private.perf_is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.perf_active_member(p_org) and exists(
  select 1 from public.organization_memberships m where m.organization_id=p_org
  and m.user_id=(select auth.uid()) and m.role in ('owner','admin') and m.active)
$$;
-- Standard Performance enables 90/180; 360 remains under the existing
-- paid credit flow. Do not promise free 360 cycles without explicit terms.
update public.commercial_plan_catalog set review_modes=array['90','180']
 where plan_key='custom_modular';
-- Existing Enterprise inclusion also fires for every organization contract.
-- Only custom-managed tenants bypass the implicit extra. All other tenants
-- retain the exact pre-existing inclusion logic.
create or replace function codezero_private.sync_included_enterprise_base(p_org uuid,p_actor text)
returns void language plpgsql security definer set search_path='' as $$
declare v_end timestamptz; v_contract timestamptz; v_before jsonb; v_changed boolean:=false;
begin
 if p_org is null or not exists(select 1 from public.organizations where id=p_org) then return; end if;
 if codezero_private.custom_contract_managed(p_org) then return; end if;
 select max(greatest(s.current_period_end,coalesce(s.grace_until,s.current_period_end))) into v_end
  from public.organization_module_subscriptions s
  where s.organization_id=p_org and s.module_key='plan_enterprise'
   and ((s.status in ('active','trialing') and s.current_period_end>now()) or (s.status='past_due' and s.grace_until>now()));
 select max(c.valid_until) into v_contract from public.organization_contracts c where c.organization_id=p_org and c.active and c.valid_until>now();
 v_end:=greatest(v_end,v_contract);
 select to_jsonb(e) into v_before from public.organization_module_entitlements e where e.organization_id=p_org and e.entitlement_key='internal_missions';
 if v_end is not null then
  insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,current_period_end)
  values(p_org,'internal_missions','included','active',1,v_end)
  on conflict(organization_id,module_key,source) do update set status='active',current_period_end=excluded.current_period_end,updated_at=now();
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources,updated_at)
  values(p_org,'internal_missions',0,v_end,true,array['included:enterprise-base'],now())
  on conflict(organization_id,entitlement_key) do update set seat_limit=0,valid_until=excluded.valid_until,active=true,sources=excluded.sources,updated_at=now();
  v_changed:=v_before is null or not (v_before->>'active')::boolean;
  if v_changed then insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after)
   values(p_org,p_actor,'entitlement_granted','internal_missions',v_before,jsonb_build_object('source','included:enterprise-base','valid_until',v_end)); end if;
 else
  update public.organization_module_subscriptions set status='expired',updated_at=now()
   where organization_id=p_org and module_key='internal_missions' and source='included' and status<>'expired';
  update public.organization_module_entitlements set active=false,updated_at=now()
   where organization_id=p_org and entitlement_key='internal_missions' and active
    and sources <@ array['included:enterprise-base','internal_missions:included'];
  if found then insert into public.commercial_audit_log(organization_id,actor,action,subject,before)
   values(p_org,p_actor,'entitlement_revoked','internal_missions',v_before); end if;
 end if;
end $$;
-- Do not alter the legacy Performance launch trigger. New custom reservations
-- remove its exact original grant transactionally in custom_offer_reserve_new.
commit;
