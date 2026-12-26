-- Garciloga · commercial_recompute_entitlements: no revocar derechos concedidos a mano. BORRADOR: no aplicar sin autorización de Isaac.
-- Autorizado por Isaac el 2026-11-15 tras la revisión del riesgo (ver INTERNAL_MISSIONS_MARKET.md).
--
-- Problema (reproducido con la definición vigente de 20261108130000): commercial_recompute_entitlements desactiva TODO derecho activo
-- que no provenga de una suscripción. Los derechos concedidos a mano, p. ej. Desempeño 360° (`performance_reviews`, 20261104112000,
-- origen 'launch_included_unbilled_20261104') para todas las organizaciones, se pierden en cuanto ocurre un evento comercial en esa
-- organización: un evento de Stripe de un módulo `commercial-v1` (commercial_apply_stripe_item) o el cron de expiración
-- (commercial_expire_entitlements) si hay cualquier otro derecho vencido. La organización interna ya está protegida por su guarda.
--
-- Corrección mínima y deliberadamente genérica (no nombra ningún módulo):
--  1. Solo se revocan derechos cuyas fuentes son todas derivadas ('modulo:fuente'). Un derecho con alguna fuente sin ':' se conserva.
--  2. Al recalcular un derecho que además se concedió a mano, se conservan las marcas manuales junto a las derivadas.
-- Todo lo demás (firma, SECURITY DEFINER, search_path, privilegios, guarda de la organización interna, alta, ajuste, auditoría y
-- liberación de asientos de los derechos derivados) es idéntico a la definición vigente. CREATE OR REPLACE conserva los privilegios.
-- Esta migración NO modifica datos: no reactiva derechos ya revocados. Para diagnosticar organizaciones afectadas (solo lectura):
--   select a.organization_id, a.created_at from public.commercial_audit_log a
--   where a.action='entitlement_revoked' and a.subject='performance_reviews' and a.before->'sources' ? 'launch_included_unbilled_20261104';
-- Requiere 20261107090000 y 20261108130000 (guarda de la organización interna).

do $guard$
begin
 if to_regprocedure('public.commercial_recompute_entitlements(uuid,text)') is null
  or to_regprocedure('codezero_private.platform_internal_org(uuid)') is null
 then raise exception 'COMMERCIAL_OR_OWNER_MIGRATION_NOT_INSTALLED'; end if;
end $guard$;

CREATE OR REPLACE FUNCTION public.commercial_recompute_entitlements(p_org uuid, p_actor text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; n integer:=0; before_row jsonb;
begin
 if codezero_private.platform_internal_org(p_org) then return 0;end if;
 perform 1 from public.organizations where id=p_org for update;
 create temporary table if not exists _cm_next(entitlement_key text primary key,seat_limit int,valid_until timestamptz,sources text[]) on commit drop;
 delete from _cm_next;
 insert into _cm_next
 select e.k, max(case when m.seat_based then s.quantity else 0 end),
        max(greatest(s.current_period_end,coalesce(s.grace_until,s.current_period_end))),
        array_agg(distinct s.module_key||':'||s.source)
 from public.organization_module_subscriptions s
 join public.commercial_modules m on m.key=s.module_key
 cross join lateral unnest(m.entitlement_keys) e(k)
 where s.organization_id=p_org and (
   (s.status in ('active','trialing') and s.current_period_end>now())
   or (s.status='past_due' and s.grace_until>now()))
 group by e.k;
 -- Si alguna fuente no es por asiento, el derecho aplica a toda la empresa (0).
 update _cm_next x set seat_limit=0 where exists(select 1 from public.organization_module_subscriptions s join public.commercial_modules m on m.key=s.module_key
   where s.organization_id=p_org and not m.seat_based and x.entitlement_key=any(m.entitlement_keys)
   and ((s.status in ('active','trialing') and s.current_period_end>now()) or (s.status='past_due' and s.grace_until>now())));
 for r in select e.* from public.organization_module_entitlements e where e.organization_id=p_org and e.active
   and not exists(select 1 from _cm_next x where x.entitlement_key=e.entitlement_key)
   -- Solo se revocan derechos DERIVADOS de suscripciones (origen 'modulo:fuente'). Los concedidos a mano
   -- (origen sin ':', p. ej. lanzamientos sin cobro) no los administra esta función y no se tocan.
   and not exists(select 1 from unnest(e.sources) src where position(':' in src)=0) loop
  update public.organization_module_entitlements set active=false,updated_at=now() where organization_id=p_org and entitlement_key=r.entitlement_key;
  delete from public.organization_module_seats where organization_id=p_org and entitlement_key=r.entitlement_key;
  insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after) values(p_org,p_actor,'entitlement_revoked',r.entitlement_key,to_jsonb(r),null);
  n:=n+1;
 end loop;
 for r in select * from _cm_next loop
  select to_jsonb(e) into before_row from public.organization_module_entitlements e where organization_id=p_org and entitlement_key=r.entitlement_key;
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources,updated_at)
   values(p_org,r.entitlement_key,r.seat_limit,r.valid_until,true,r.sources,now())
   on conflict(organization_id,entitlement_key) do update set seat_limit=excluded.seat_limit,valid_until=excluded.valid_until,active=true,
     -- Se conservan las marcas de concesión manual (sin ':') junto a las derivadas.
     sources=excluded.sources||array(select s from unnest(public.organization_module_entitlements.sources) s where position(':' in s)=0),updated_at=now();
  if before_row is null or not (before_row->>'active')::boolean or (before_row->>'seat_limit')::int<>r.seat_limit or (before_row->>'valid_until')::timestamptz<>r.valid_until then
   insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after)
    values(p_org,p_actor,case when before_row is null or not (before_row->>'active')::boolean then 'entitlement_granted' else 'entitlement_adjusted' end,r.entitlement_key,before_row,to_jsonb(r));
   n:=n+1;
  end if;
  -- Reducción de asientos: se retiran las asignaciones más recientes que excedan el límite.
  if r.seat_limit>0 then
   with excess as (select user_id from public.organization_module_seats where organization_id=p_org and entitlement_key=r.entitlement_key
     order by assigned_at asc,user_id offset r.seat_limit)
   delete from public.organization_module_seats s using excess where s.organization_id=p_org and s.entitlement_key=r.entitlement_key and s.user_id=excess.user_id;
  end if;
 end loop;
 return n;
end $function$;
