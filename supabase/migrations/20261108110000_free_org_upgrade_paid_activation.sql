-- Keep organization UUID, employees, invitations and audit on paid conversion.
-- Conversion is atomic, performed ONLY in verified paid Stripe seat renewal RPC.
alter table public.free_organizations
 add column if not exists upgraded_at timestamptz,
 add column if not exists upgraded_organization_id uuid references public.organizations(id),
 add column if not exists upgrade_checkout_expires_at timestamptz;
alter table public.company_seat_orders
 add column if not exists free_organization_id uuid references public.free_organizations(id),
 add column if not exists free_upgrade_checkout_id text,
 add column if not exists free_upgrade_currency text;
create unique index if not exists company_seat_orders_one_free_upgrade
 on public.company_seat_orders(free_organization_id) where free_organization_id is not null;

create or replace function public.free_org_upgrade_reserve(p_actor uuid,p_org uuid,p_expires timestamptz)
returns integer language plpgsql set search_path to '' as $$
declare used_seats integer;
begin
 perform 1 from public.free_organizations
   where id=p_org and owner_id=p_actor and active and upgraded_at is null for update;
 if not found then raise exception 'FORBIDDEN';end if;
 select 1+
   (select count(*) from public.free_organization_memberships where organization_id=p_org and role='employee')+
   (select count(distinct email) from public.free_organization_invitations
     where organization_id=p_org and accepted_at is null and revoked_at is null and expires_at>now()) into used_seats;
 if p_expires<=now() or p_expires>now()+interval '45 minutes' then raise exception 'INVALID_EXPIRATION';end if;
 update public.free_organizations set upgrade_checkout_expires_at=p_expires where id=p_org;
 return used_seats;
end $$;
revoke all on function public.free_org_upgrade_reserve(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.free_org_upgrade_reserve(uuid,uuid,timestamptz) to service_role;

-- Freeze membership growth during checkout to keep the prepaid seat count authoritative.
create or replace function public.free_org_invite(p_actor uuid,p_org uuid,p_email text)
returns uuid language plpgsql set search_path to '' as $$
declare v_invite uuid; v_email text:=lower(btrim(coalesce(p_email,'')));
        v_occupied integer;
begin
  if length(v_email)>200 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'INVALID_EMAIL';
  end if;
  perform 1 from public.free_organizations
    where id=p_org and owner_id=p_actor and active for update;
  if not found then raise exception 'FORBIDDEN'; end if;
 if coalesce((select upgrade_checkout_expires_at>now() from public.free_organizations where id=p_org),false) then raise exception 'UPGRADE_PENDING';end if;
  if exists (select 1 from public.free_organization_memberships m
     join auth.users u on u.id=m.user_id
     where m.organization_id=p_org and lower(u.email)=v_email) then
    raise exception 'ALREADY_MEMBER';
  end if;
  select id into v_invite from public.free_organization_invitations
    where organization_id=p_org and email=v_email and accepted_at is null
     and revoked_at is null and expires_at>now()
    order by created_at desc limit 1;
  if v_invite is not null then return v_invite; end if;
  select (
    (select count(*) from public.free_organization_memberships
      where organization_id=p_org and role='employee')
    + (select count(distinct i.email) from public.free_organization_invitations i
      where i.organization_id=p_org and i.accepted_at is null
      and i.revoked_at is null and i.expires_at>now()
      and not exists (select 1 from public.free_organization_memberships m
        join auth.users u on u.id=m.user_id
        where m.organization_id=p_org and lower(u.email)=i.email))
  ) into v_occupied;
  if v_occupied>=5 then raise exception 'FREE_SEAT_LIMIT'; end if;
  insert into public.free_organization_invitations
    (organization_id,email,invited_by) values(p_org,v_email,p_actor)
    returning id into v_invite;
  insert into public.free_organization_audit(organization_id,actor_id,action)
  values(p_org,p_actor,'free_invited');
  return v_invite;
end $$;
create or replace function public.free_org_accept(p_actor uuid,p_invite uuid)
returns uuid language plpgsql set search_path to '' as $$
declare v_record public.free_organization_invitations%rowtype;
        v_email text; v_name text; v_occupied integer;
begin
  select organization_id into v_record.organization_id
  from public.free_organization_invitations where id=p_invite;
  if v_record.organization_id is null then raise exception 'INVITATION_UNAVAILABLE'; end if;
  perform 1 from public.free_organizations where id=v_record.organization_id and active for update;
  if not found then raise exception 'INVITATION_UNAVAILABLE'; end if;
 if coalesce((select upgrade_checkout_expires_at>now() from public.free_organizations where id=v_record.organization_id),false) then raise exception 'UPGRADE_PENDING';end if;
  select * into v_record from public.free_organization_invitations where id=p_invite for update;
  if v_record.revoked_at is not null or v_record.accepted_at is not null or v_record.expires_at<=now()
     then raise exception 'INVITATION_UNAVAILABLE'; end if;
  select lower(u.email),left(coalesce(nullif(btrim(p.full_name),''),'Colaborador'),120)
    into v_email,v_name from auth.users u join public.profiles p on p.id=u.id
    where u.id=p_actor and u.email_confirmed_at is not null and p.status='active';
  if v_email is null or v_email<>v_record.email then raise exception 'EMAIL_MISMATCH'; end if;
  if exists(select 1 from public.free_organization_memberships
      where organization_id=v_record.organization_id and user_id=p_actor)
      then raise exception 'ALREADY_MEMBER'; end if;
  select count(*) into v_occupied from public.free_organization_memberships
    where organization_id=v_record.organization_id and role='employee';
  if v_occupied>=5 then raise exception 'FREE_SEAT_LIMIT'; end if;
  insert into public.free_organization_memberships(organization_id,user_id,display_name,role)
    values(v_record.organization_id,p_actor,v_name,'employee');
  update public.free_organization_invitations set accepted_at=now(),accepted_by=p_actor
    where id=p_invite;
  insert into public.free_organization_audit(organization_id,actor_id,target_id,action)
    values(v_record.organization_id,p_actor,p_actor,'free_joined');
  return v_record.organization_id;
end $$;

-- Preserve the original paid-seat flow for non-Free organizations.
CREATE OR REPLACE FUNCTION public.sync_company_seat_subscription(p_order uuid, p_subscription text, p_customer text, p_plan text, p_seats integer, p_until timestamp with time zone, p_active boolean, p_paid boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare order_row public.company_seat_orders;org uuid;person public.profiles;free_row public.free_organizations;free_used integer;
begin
 select * into order_row from public.company_seat_orders where id=p_order for update;
 if order_row.id is null or order_row.stripe_customer_id is not null and order_row.stripe_customer_id<>p_customer or order_row.stripe_subscription_id is not null and order_row.stripe_subscription_id<>p_subscription then raise exception 'INVALID_ORDER';end if;
 if p_plan is null or p_seats is null or p_until is null or p_active is null or p_paid is null or p_plan not in ('starter','pro') or p_seats<5 or p_seats>100000 or p_subscription is null or p_customer is null then raise exception 'INVALID_SEATS';end if;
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
end $function$

