-- Extend current-member seat delivery to future members of a paid custom tenant.
-- Existing tenants and unrelated commercial entitlements are unaffected.
begin;
create function codezero_private.custom_offer_member_seats() returns trigger
language plpgsql security definer set search_path='' as $$
declare d public.custom_commercial_offer_deliveries; e record; target uuid;
begin
 if tg_op='DELETE' then target:=old.organization_id; else target:=new.organization_id; end if;
 select * into d from public.custom_commercial_offer_deliveries where organization_id=target;
 if not found then return null;end if;
 if tg_op='DELETE' then
  delete from public.organization_module_seats where organization_id=target and user_id=old.user_id
   and entitlement_key=any(d.entitlement_keys);
  return null;
 end if;
 if not new.active then
  delete from public.organization_module_seats where organization_id=target and user_id=new.user_id
   and entitlement_key=any(d.entitlement_keys);
  return null;
 end if;
 if d.state<>'active' or d.paid_until<=now() or not exists(
  select 1 from public.organization_contracts k where k.organization_id=target
  and k.reference=d.stripe_subscription_id and k.plan_name='custom_modular' and k.active and k.valid_until>now())
 then return null;end if;
 for e in select entitlement_key,seat_limit from public.organization_module_entitlements
  where organization_id=target and entitlement_key=any(d.entitlement_keys)
  and active and valid_until>now() and seat_limit>0 for update loop
  if exists(select 1 from public.organization_module_seats where organization_id=target
   and entitlement_key=e.entitlement_key and user_id=new.user_id) then continue;end if;
  if (select count(*) from public.organization_module_seats where organization_id=target
    and entitlement_key=e.entitlement_key)>=e.seat_limit then raise exception 'CUSTOM_DELIVERY_ASSIGNMENT_LIMIT';end if;
  insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by)
   values(target,e.entitlement_key,new.user_id,(select requester_id from public.custom_commercial_offer_orders where offer_id=d.offer_id))
   on conflict do nothing;
 end loop;
 return null;
end $$;
revoke all on function codezero_private.custom_offer_member_seats() from public,anon,authenticated;
create trigger custom_offer_member_seats after insert or update of active or delete on public.organization_memberships
 for each row execute function codezero_private.custom_offer_member_seats();
commit;
