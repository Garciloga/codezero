-- Revierte 20261114140000_commercial_recompute_preserve_manual_grants.sql (borrador): restaura la definición de 20261108130000.
-- Vuelve a revocar derechos concedidos a mano ante un recálculo (el comportamiento anterior).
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
   and not exists(select 1 from _cm_next x where x.entitlement_key=e.entitlement_key) loop
  update public.organization_module_entitlements set active=false,updated_at=now() where organization_id=p_org and entitlement_key=r.entitlement_key;
  delete from public.organization_module_seats where organization_id=p_org and entitlement_key=r.entitlement_key;
  insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after) values(p_org,p_actor,'entitlement_revoked',r.entitlement_key,to_jsonb(r),null);
  n:=n+1;
 end loop;
 for r in select * from _cm_next loop
  select to_jsonb(e) into before_row from public.organization_module_entitlements e where organization_id=p_org and entitlement_key=r.entitlement_key;
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources,updated_at)
   values(p_org,r.entitlement_key,r.seat_limit,r.valid_until,true,r.sources,now())
   on conflict(organization_id,entitlement_key) do update set seat_limit=excluded.seat_limit,valid_until=excluded.valid_until,active=true,sources=excluded.sources,updated_at=now();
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
