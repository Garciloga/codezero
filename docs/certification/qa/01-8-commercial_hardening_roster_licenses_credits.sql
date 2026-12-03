-- PARTE 8 · Pegar COMPLETO en el SQL Editor y ejecutar. Primero en garciloga-qa; luego en codezero (producción).
-- Roster real para ciclos 360, créditos 360 comprados, licencia por operador de Screening y corrección del checkout de planes. Aditiva.

-- Bloque 2 · endurecimiento comercial (observaciones del propietario, 2026-11-21):
--  1. Screening: además del rol owner/admin, el operador debe tener licencia del módulo `screening`
--     (org_module_access: derecho activo y, si es por asiento, asiento asignado a esa persona).
--  2. Ciclos 360 incluidos: el número de evaluados sale del roster real (miembros activos con
--     derecho `performance_reviews`), nunca del número que escribe el admin.
--  3. Créditos 360 comprados: paquetes Team 12 / Business 21 / Corporate 45 / Enterprise 100 que
--     se consumen una sola vez cuando el plan no cubre el ciclo. Alta solo por service_role.
--  4. Corrige que el checkout de planes exigiera licencia de Screening (commercial_org_admin).
-- Aditiva. No cambia datos existentes ni la función de derechos.
begin;

-- 1 · Licencia por operador -------------------------------------------------------------------
create or replace function codezero_private.screening_is_admin(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=(select auth.uid())
   and m.active and m.role in ('owner','admin'))
   and codezero_private.departure_access_allowed(p_org)
   and coalesce(codezero_private.org_module_access(p_org,(select auth.uid()),'screening'),false)
$$;

-- 2 · Roster real -----------------------------------------------------------------------------
create or replace function codezero_private.perf_360_roster_count(p_org uuid)
returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.organization_memberships m
 where m.organization_id=p_org and m.active
   and coalesce(codezero_private.org_module_access(p_org,m.user_id,'performance_reviews'),false)
$$;
revoke all on function codezero_private.perf_360_roster_count(uuid) from public,anon,authenticated;

-- Compatibilidad con bases preexistentes: perf_360_cycle_credits ya representa
-- cupos growth_included/complete_included y compras de otra versión.
-- Nunca añadir columnas ni modificar sus checks/políticas: los créditos comerciales
-- nuevos residen en perf_360_purchased_cycle_credits.
-- 3 · Créditos comprados ----------------------------------------------------------------------
create table if not exists public.perf_360_purchased_cycle_credits (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 package_key text not null check (package_key in ('team','business','corporate','enterprise')),
 capacity smallint not null,
 source text not null check (source in ('stripe_test','stripe','manual_owner')),
 external_reference text unique check (external_reference is null or char_length(external_reference) between 3 and 200),
 granted_at timestamptz not null default now(),
 expires_at timestamptz,
 consumed_cycle_id uuid unique,
 consumed_by uuid,
 consumed_at timestamptz,
 check ((package_key,capacity) in (('team',12),('business',21),('corporate',45),('enterprise',100))),
 check ((consumed_cycle_id is null) = (consumed_at is null)),
 foreign key (organization_id,consumed_cycle_id) references public.perf_review_cycles(organization_id,id)
);
create index if not exists perf_360_purchased_credits_available_idx on public.perf_360_purchased_cycle_credits(organization_id,capacity) where consumed_cycle_id is null;
alter table public.perf_360_purchased_cycle_credits enable row level security;
revoke all on public.perf_360_purchased_cycle_credits from public,anon,authenticated;
grant select on public.perf_360_purchased_cycle_credits to authenticated;
drop policy if exists perf_360_purchased_credits_admin_read on public.perf_360_purchased_cycle_credits;
create policy perf_360_purchased_credits_admin_read on public.perf_360_purchased_cycle_credits for select to authenticated
 using (codezero_private.perf_is_org_admin(organization_id));

-- Alta de un crédito (webhook de pago verificado o el propietario). Idempotente por referencia.
create or replace function public.perf_360_credit_grant(p_org uuid,p_package text,p_source text,p_reference text,p_expires timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_cap smallint; v_id uuid; c public.perf_360_purchased_cycle_credits;
begin
 v_cap := case p_package when 'team' then 12 when 'business' then 21 when 'corporate' then 45 when 'enterprise' then 100 end;
 if p_org is null or v_cap is null or p_source not in ('stripe_test','stripe','manual_owner')
  or p_reference is null or char_length(p_reference) not between 3 and 200 or (p_expires is not null and p_expires<=now())
 then raise exception 'CREDIT_BAD_INPUT' using errcode='22023'; end if;
 select * into c from public.perf_360_purchased_cycle_credits where external_reference=p_reference;
 if found then
  if c.organization_id<>p_org or c.package_key<>p_package then raise exception 'CREDIT_REFERENCE_REUSED' using errcode='22023'; end if;
  return jsonb_build_object('creditId',c.id,'duplicate',true);
 end if;
 insert into public.perf_360_purchased_cycle_credits(organization_id,package_key,capacity,source,external_reference,expires_at)
 values(p_org,p_package,v_cap,p_source,p_reference,p_expires) returning id into v_id;
 return jsonb_build_object('creditId',v_id,'duplicate',false);
end $$;
revoke all on function public.perf_360_credit_grant(uuid,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.perf_360_credit_grant(uuid,text,text,text,timestamptz) to service_role;

-- Reclamo de ciclo: roster real; primero el cupo del plan, luego un crédito comprado. Nunca cobra.
-- p_evaluated se conserva por compatibilidad de firma y se ignora.
create or replace function public.perf_360_claim_included_cycle(p_cycle uuid,p_evaluated integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; k public.organization_contracts; p public.commercial_plan_catalog;
 v_year smallint := extract(year from now())::smallint; v_used int; v_id uuid; v_roster int; cr public.perf_360_purchased_cycle_credits;
begin
 select * into c from public.perf_review_cycles where id=p_cycle for update;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id) or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode<>'360' then return jsonb_build_object('included',false,'reason','not_360'); end if;
 if exists(select 1 from public.perf_360_included_cycle_claims where cycle_id=p_cycle)
 then return jsonb_build_object('included',true,'charge',false,'reason','already_claimed','source','plan'); end if;
 if exists(select 1 from public.perf_360_purchased_cycle_credits where consumed_cycle_id=p_cycle)
 then return jsonb_build_object('included',true,'charge',false,'reason','already_claimed','source','purchased_credit'); end if;
 perform 1 from public.organizations where id=c.organization_id for update;
 v_roster := codezero_private.perf_360_roster_count(c.organization_id);
 if v_roster < 12 then raise exception '360_GROUP_MIN_12' using errcode='22023'; end if;
 if v_roster > 100 then return jsonb_build_object('included',false,'reason','over_100_multiple_cycles','evaluated',v_roster); end if;
 select * into k from public.organization_contracts where organization_id=c.organization_id and active and valid_until>now();
 if found then select * into p from public.commercial_plan_catalog where plan_key=k.plan_name; end if;
 -- a) cupo anual del plan
 if k.organization_id is not null and p.plan_key is not null and p.included_360_cycles_per_year>0 and v_roster<=k.seat_limit then
  select count(*) into v_used from public.perf_360_included_cycle_claims where organization_id=c.organization_id and plan_year=v_year;
  if v_used < p.included_360_cycles_per_year then
   insert into public.perf_360_included_cycle_claims(organization_id,cycle_id,plan_key,plan_year,evaluated_count,claimed_by)
   values(c.organization_id,p_cycle,p.plan_key,v_year,v_roster,auth.uid()) returning id into v_id;
   return jsonb_build_object('included',true,'charge',false,'source','plan','claimId',v_id,'evaluated',v_roster,
     'remaining',p.included_360_cycles_per_year-v_used-1);
  end if;
 end if;
 -- b) crédito comprado vigente más pequeño que cubra al roster
 select * into cr from public.perf_360_purchased_cycle_credits
  where organization_id=c.organization_id and consumed_cycle_id is null and capacity>=v_roster
    and (expires_at is null or expires_at>now())
  order by capacity, granted_at limit 1 for update skip locked;
 if found then
  update public.perf_360_purchased_cycle_credits set consumed_cycle_id=p_cycle,consumed_by=auth.uid(),consumed_at=now() where id=cr.id;
  return jsonb_build_object('included',true,'charge',false,'source','purchased_credit','creditId',cr.id,'package',cr.package_key,'evaluated',v_roster);
 end if;
 return jsonb_build_object('included',false,'evaluated',v_roster,'reason',
  case when k.organization_id is null then 'no_active_contract'
       when p.plan_key is null or p.included_360_cycles_per_year=0 then 'plan_without_included_cycles'
       when v_roster>k.seat_limit then 'evaluated_exceed_licensed_seats'
       else 'yearly_allowance_used' end);
end $$;
-- 4 · Corrección: el checkout de planes (20261120120000) reutilizaba screening_is_admin. Con la
--     licencia por operador de arriba, un admin sin licencia de Screening no podría comprar el plan
--     que se la da. La compra solo exige ser owner/admin activo de la empresa.
create or replace function codezero_private.commercial_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=(select auth.uid())
   and m.active and m.role in ('owner','admin'))
   and codezero_private.departure_access_allowed(p_org)
$$;
revoke all on function codezero_private.commercial_org_admin(uuid) from public,anon;
grant execute on function codezero_private.commercial_org_admin(uuid) to authenticated;

drop policy if exists plan_test_orders_admin_read on public.commercial_plan_test_orders;
create policy plan_test_orders_admin_read on public.commercial_plan_test_orders for select to authenticated
 using (codezero_private.commercial_org_admin(organization_id));

create or replace function public.commercial_plan_test_order_create(p_org uuid,p_plan text,p_seats integer,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.commercial_plan_catalog; o public.commercial_plan_test_orders; k public.organization_contracts;
begin
 if p_org is null or not codezero_private.commercial_org_admin(p_org) then raise exception 'PLAN_FORBIDDEN' using errcode='42501'; end if;
 select * into o from public.commercial_plan_test_orders where request_key=p_request;
 if found then
  if o.organization_id<>p_org or o.plan_key<>p_plan or o.seats<>p_seats then raise exception 'PLAN_REQUEST_KEY_REUSED' using errcode='22023'; end if;
  return jsonb_build_object('orderId',o.id,'unitAmountCents',o.unit_amount_cents,'existing',true,'sessionId',o.stripe_session_id);
 end if;
 select * into p from public.commercial_plan_catalog where plan_key=p_plan;
 if not found or p.audience<>'company' or p.proposed_annual_monthly_mxn<=0 or p.status='retired'
 then raise exception 'PLAN_NOT_PURCHASABLE' using errcode='22023'; end if;
 if p_seats is null or p_seats < greatest(p.min_seats,5) or p_seats > 100000 then raise exception 'PLAN_MIN_SEATS' using errcode='22023'; end if;
 select * into k from public.organization_contracts where organization_id=p_org;
 if found and k.active and k.valid_until>now() and k.reference not like 'stripe-test:%'
 then raise exception 'LEGACY_CONTRACT_MIGRATION_REQUIRED' using errcode='22023'; end if;
 if found and k.active and k.valid_until>now() and k.plan_name=p_plan and k.seat_limit>=p_seats
 then raise exception 'PLAN_ALREADY_ACTIVE' using errcode='22023'; end if;
 if found and k.active and k.valid_until>now() and p_seats < k.seat_limit
 then raise exception 'PLAN_SEAT_REDUCTION_AT_RENEWAL' using errcode='22023'; end if;
 insert into public.commercial_plan_test_orders(organization_id,plan_key,seats,unit_amount_cents,request_key,actor_id)
 values(p_org,p_plan,p_seats,(p.proposed_annual_monthly_mxn*12*100)::integer,p_request,auth.uid()) returning * into o;
 -- Upgrades/seat expansions modify the existing TEST subscription (Stripe prorates); never a second one.
 return jsonb_build_object('orderId',o.id,'unitAmountCents',o.unit_amount_cents,'existing',false,'sessionId',null,
  'existingSubscription',case when found and k.active and k.valid_until>now() and k.reference like 'stripe-test:sub_%'
    then substr(k.reference,13) end);
end $$;

create or replace function public.commercial_plan_test_order_bind(p_order uuid,p_session text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o public.commercial_plan_test_orders;
begin
 select * into o from public.commercial_plan_test_orders where id=p_order for update;
 if not found or o.actor_id<>auth.uid() or not codezero_private.commercial_org_admin(o.organization_id) then raise exception 'PLAN_FORBIDDEN' using errcode='42501'; end if;
 if p_session is null or p_session !~ '^cs_test_[A-Za-z0-9]+$' then raise exception 'PLAN_TEST_SESSION_REQUIRED' using errcode='22023'; end if;
 if o.stripe_session_id is not null and o.stripe_session_id<>p_session then raise exception 'PLAN_SESSION_ALREADY_BOUND' using errcode='22023'; end if;
 update public.commercial_plan_test_orders set stripe_session_id=p_session,updated_at=now() where id=p_order;
 return true;
end $$;
commit;
