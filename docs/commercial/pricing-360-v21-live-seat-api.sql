-- Additive production staged API: no checkout, no certification, no legacy ACL modifications.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
-- Private definer reads only caller's own rights. No actor argument.
create function codezero_private.pricing_v21_my_modules(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a uuid:=(select auth.uid()); modules jsonb;
begin
 if a is null or not codezero_private.commercial_member(p_org,a) then
  raise exception 'V21_MEMBER_REQUIRED' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(m.module_key order by m.module_key),'[]'::jsonb)
 into modules from (select distinct r.module_key from codezero_private.pricing_v21_live_module_rules r) m
 where codezero_private.pricing_v21_live_has_access(p_org,a,m.module_key);
 return jsonb_build_object('catalogVersion','2026-11-26-v2.1','modules',modules);
end $$;
create function public.pricing_v21_my_modules(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.pricing_v21_my_modules(p_org);
$$;
-- Manager-only seat inventory. No employee email, invoice or provider identifiers.
create function codezero_private.pricing_v21_seat_status(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a uuid:=(select auth.uid()); o record; assigned jsonb; enabled boolean;
begin
 if a is null or not codezero_private.commercial_admin(p_org,a) then
  raise exception 'V21_ADMIN_REQUIRED' using errcode='42501';
 end if;
 if codezero_private.platform_internal_org(p_org) then
  return jsonb_build_object('status','internal_exempt','canManage',false,'assigned','[]'::jsonb);
 end if;
 select activation_enabled into strict enabled from codezero_private.pricing_v21_live_release where singleton;
 select x.id,x.plan_key,x.seats,x.status,l.status as license_status,l.paid_from,l.paid_until,p.enabled as price_enabled
 into o from codezero_private.pricing_v21_live_orders x
 join codezero_private.pricing_v21_live_prices p on p.stripe_price_id=x.stripe_price_id
 left join codezero_private.pricing_v21_live_licenses l on l.order_id=x.id and l.organization_id=x.organization_id
 where x.organization_id=p_org and x.status in ('reserved','session_bound','paid','suspended');
 if not found then return jsonb_build_object('status',case when enabled then 'no_order' else 'release_disabled' end,'canManage',false,'assigned','[]'::jsonb);end if;
 select coalesce(jsonb_agg(jsonb_build_object('userId',s.user_id,'slot',s.slot,'activeMember',codezero_private.commercial_member(p_org,s.user_id)) order by s.slot),'[]'::jsonb) into assigned
 from codezero_private.pricing_v21_live_seats s where s.order_id=o.id and s.organization_id=p_org;
 return jsonb_build_object('status',o.status,'plan',o.plan_key,'seatLimit',o.seats,'paidUntil',o.paid_until,'assigned',assigned,'canManage',coalesce(enabled and o.price_enabled and o.status='paid' and o.license_status='active' and o.paid_from<=now() and o.paid_until>now() and exists(select 1 from codezero_private.pricing_v21_live_module_rules m where m.plan_key=o.plan_key) and not exists(select 1 from codezero_private.pricing_v21_live_module_rules m where m.plan_key=o.plan_key and not m.certified),false));
end $$;
create function public.pricing_v21_seat_status(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.pricing_v21_seat_status(p_org);
$$;
-- Identity comes from authenticated JWT; never from browser-supplied actor ID.
create function codezero_private.pricing_v21_manage_seat(p_org uuid,p_target uuid,p_assign boolean)
returns text language plpgsql security definer set search_path='' as $$
declare a uuid:=(select auth.uid());
begin
 if a is null or not codezero_private.commercial_admin(p_org,a) then raise exception 'V21_ADMIN_REQUIRED' using errcode='42501';end if;
 if p_target is null or p_assign is null then raise exception 'V21_INVALID_REQUEST' using errcode='22023';end if;
 if not exists(select 1 from codezero_private.pricing_v21_live_release where singleton and activation_enabled) then raise exception 'V21_RELEASE_DISABLED' using errcode='22023';end if;
 return codezero_private.pricing_v21_live_assign(p_org,a,p_target,p_assign);
end $$;
create function public.pricing_v21_manage_seat(p_org uuid,p_target uuid,p_assign boolean)
returns text language sql security invoker set search_path='' as $$
 select codezero_private.pricing_v21_manage_seat(p_org,p_target,p_assign);
$$;
revoke all on function codezero_private.pricing_v21_my_modules(uuid),public.pricing_v21_my_modules(uuid),codezero_private.pricing_v21_seat_status(uuid),public.pricing_v21_seat_status(uuid),codezero_private.pricing_v21_manage_seat(uuid,uuid,boolean),public.pricing_v21_manage_seat(uuid,uuid,boolean) from public,anon,authenticated,service_role,authenticator;
grant execute on function codezero_private.pricing_v21_my_modules(uuid),public.pricing_v21_my_modules(uuid),codezero_private.pricing_v21_seat_status(uuid),public.pricing_v21_seat_status(uuid),codezero_private.pricing_v21_manage_seat(uuid,uuid,boolean),public.pricing_v21_manage_seat(uuid,uuid,boolean) to authenticated;
commit;