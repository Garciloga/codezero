-- Garciloga F1 / CodeZero - disposable QA DRAFT ONLY - 2026-10-13
-- DO NOT DEPLOY TO PRODUCTION, OR APPLY TO THE CURRENT CONNECTED SUPABASE.
-- This is an isolated replacement of the EXISTING service-role RPC body,
-- preserving its signature, current approved seat limits, plan pricing,
-- SECURITY INVOKER and original permissions.
-- Prior migration: 20261008081159_owner_and_seat_billing.sql.
-- The added guard locks the current organization_contracts.reference and
-- refuses events for an expired/replaced subscription. It intentionally
-- prevents implicit re-linking: implement paid replacement through a separate
-- audited operation with owner verification and concurrency tests.
-- QA: migrations on disposable Postgres, old/new sub replay, cancellation,
-- org row/contract row locks, concurrent updates, rollback, auth cross tenant.
-- NO automatic release when GitHub Actions quota refreshes on 2026-11-01.

begin;
create or replace function public.sync_company_seat_subscription(p_order uuid,p_subscription text,p_customer text,p_plan text,p_seats integer,p_until timestamptz,p_active boolean,p_paid boolean) returns uuid language plpgsql set search_path='' as $$
declare order_row public.company_seat_orders;org uuid;person public.profiles;current_reference text;
begin
 select * into order_row from public.company_seat_orders where id=p_order for update;
 if order_row.id is null or order_row.stripe_customer_id is not null and order_row.stripe_customer_id<>p_customer or order_row.stripe_subscription_id is not null and order_row.stripe_subscription_id<>p_subscription then raise exception 'INVALID_ORDER';end if;
 if p_plan is null or p_seats is null or p_until is null or p_active is null or p_paid is null or p_plan not in ('starter','pro') or p_seats<5 or p_seats>100000 or p_subscription is null or p_customer is null then raise exception 'INVALID_SEATS';end if;
 select * into person from public.profiles where id=order_row.requester_id;
 if person.id is null or person.role='owner' or person.status<>'active' or codezero_private.company_verified_email(person.id) is null then raise exception 'INVALID_RESPONSIBLE';end if;
 org=order_row.organization_id;
 if org is null then
  if not p_active or not p_paid or p_until<=now() or p_plan<>order_row.plan_name or p_seats<>order_row.requested_seats then return null;end if;
  insert into public.organizations(name) values(order_row.company_name) returning id into org;
  insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
  values(org,p_subscription,p_seats,p_plan,p_until,true,person.id);
  insert into public.organization_memberships(organization_id,user_id,display_name,role) values(org,person.id,coalesce(nullif(person.full_name,''),'Responsable'),'owner');
  perform public.rebuild_organization_access(org);
 end if;
 perform 1 from public.organizations where id=org for update;
 -- Fence stale subscription events inside the same database transaction.
 -- A future subscription takeover must use a separately audited re-link flow.
 select reference into current_reference from public.organization_contracts
  where organization_id=org for update;
 if current_reference is distinct from p_subscription then
  raise exception 'SEAT_CONTRACT_SUBSCRIPTION_MISMATCH';
 end if;
 if p_active and public.company_seat_usage(org)>p_seats then raise exception 'SEATS_BELOW_USAGE';end if;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 values(org,p_subscription,p_seats,p_plan,p_until,p_active and p_paid,person.id)
 on conflict(organization_id) do update set seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,
 valid_until=case when excluded.active then excluded.valid_until else public.organization_contracts.valid_until end,
 active=excluded.active,updated_at=now();
 update public.company_seat_orders set organization_id=org,stripe_subscription_id=p_subscription,stripe_customer_id=p_customer,status=case when p_active and p_paid then 'active' else 'inactive' end,updated_at=now() where id=p_order;
 return org;
end $$;
revoke all on function public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean) from public,anon,authenticated;
grant execute on function public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean) to service_role;
commit;

-- QA rollback for disposable DB: re-create the exact original function from
-- supabase/migrations/20261008081159_owner_and_seat_billing.sql.
-- Do NOT use DROP FUNCTION for rollback: avoid breaking dependent code.
