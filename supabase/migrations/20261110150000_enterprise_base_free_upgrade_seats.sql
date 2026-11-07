-- Permit the existing signed company-seat checkout to activate the approved
-- Enterprise Base monthly subscription on a Free-to-Paid conversion.
-- Verified payment, org/member/invite preservation, capacities and owner exemption
-- are unchanged. No clients migrate merely by applying this migration.
begin;
CREATE OR REPLACE FUNCTION public.sync_company_seat_subscription(p_order uuid, p_subscription text, p_customer text, p_plan text, p_seats integer, p_until timestamp with time zone, p_active boolean, p_paid boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare order_row public.company_seat_orders;org uuid;person public.profiles;free_row public.free_organizations;free_used integer;
begin
 select * into order_row from public.company_seat_orders where id=p_order for update;
 if order_row.id is null or order_row.stripe_customer_id is not null and order_row.stripe_customer_id<>p_customer or order_row.stripe_subscription_id is not null and order_row.stripe_subscription_id<>p_subscription then raise exception 'INVALID_ORDER';end if;
 if p_plan is null or p_seats is null or p_until is null or p_active is null or p_paid is null or p_plan not in ('starter','pro','enterprise') or p_seats<5 or p_seats>100000 or p_subscription is null or p_customer is null then raise exception 'INVALID_SEATS';end if;
 select * into person from public.profiles where id=order_row.requester_id;
 if person.id is null or person.role='owner' or person.status<>'active' or codezero_private.company_verified_email(person.id) is null then raise exception 'INVALID_RESPONSIBLE';end if;
 org=order_row.organization_id;
 if org is null then
  if not p_active or not p_paid or p_until<=now() or p_plan<>order_row.plan_name or p_seats<>order_row.requested_seats then return null;end if;
  if order_row.free_organization_id is not null then
   select * into free_row from public.free_organizations where id=order_row.free_organization_id for update;
   if free_row.id is null or not free_row.active or free_row.owner_id<>person.id
     or free_row.upgraded_at is not null then raise exception 'FREE_ORGANIZATION_UNAVAILABLE';end if;
   select 1+
     (select count(*) from public.free_organization_memberships where organization_id=free_row.id and role='employee')+
     (select count(distinct email) from public.free_organization_invitations where organization_id=free_row.id
       and accepted_at is null and revoked_at is null and expires_at>now()) into free_used;
   if free_used>p_seats then raise exception 'SEATS_BELOW_USAGE';end if;
   org:=free_row.id;
   insert into public.organizations(id,name) values(org,free_row.name);
   insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
    values(org,p_subscription,p_seats,p_plan,p_until,true,person.id);
   insert into public.organization_memberships(organization_id,user_id,display_name,role)
    select org,m.user_id,m.display_name,case when m.user_id=person.id then 'owner' else 'learner' end
    from public.free_organization_memberships m where m.organization_id=org;
   if not exists(select 1 from public.organization_memberships
      where organization_id=org and user_id=person.id and role='owner') then
     raise exception 'FREE_OWNER_NOT_PRESENT';end if;
   insert into public.organization_invitations(id,organization_id,email,role,created_by,expires_at)
    select i.id,org,i.email,'learner',i.invited_by,i.expires_at from public.free_organization_invitations i
    where i.organization_id=org and i.accepted_at is null and i.revoked_at is null and i.expires_at>now();
   perform public.rebuild_organization_access(org);
   update public.free_organizations set active=false,upgraded_at=now(),upgraded_organization_id=org,
       upgrade_checkout_expires_at=null where id=org;
   insert into public.free_organization_audit(organization_id,actor_id,action)
      values(org,person.id,'upgraded_after_verified_paid_subscription');
  else
   insert into public.organizations(name) values(order_row.company_name) returning id into org;
   insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
    values(org,p_subscription,p_seats,p_plan,p_until,true,person.id);
   insert into public.organization_memberships(organization_id,user_id,display_name,role)
    values(org,person.id,coalesce(nullif(person.full_name,''),'Responsable'),'owner');
   perform public.rebuild_organization_access(org);
  end if;
 end if;
 perform 1 from public.organizations where id=org for update;
 if p_active and public.company_seat_usage(org)>p_seats then raise exception 'SEATS_BELOW_USAGE';end if;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 values(org,p_subscription,p_seats,p_plan,p_until,p_active and p_paid,person.id)
 on conflict(organization_id) do update set seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,
 valid_until=case when excluded.active then excluded.valid_until else public.organization_contracts.valid_until end,
 active=excluded.active,updated_at=now();
 update public.company_seat_orders set organization_id=org,stripe_subscription_id=p_subscription,stripe_customer_id=p_customer,status=case when p_active and p_paid then 'active' else 'inactive' end,updated_at=now() where id=p_order;
 return org;
end $function$;

revoke all on function public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean)
 from public,anon,authenticated;
grant execute on function public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean)
 to service_role;
commit;
