-- Garciloga · Mercado interno de misiones incluido en el asiento base Enterprise. BORRADOR: no aplicar sin autorización de Isaac.
-- Decisión de Isaac (2026-11-15): el módulo va incluido en "Enterprise Base" (catálogo: includedIn=['enterprise']).
-- Sin precio propio, sin Stripe, sin checkout, sin cambios de planes ni cuotas.
--
-- Diseño (y por qué):
--  * NO se modifican las claves de `plan_enterprise` (company_workspace + plan_enterprise): están fijadas por la certificación QA.
--  * `internal_missions` es un ítem propio. Su derecho se DERIVA del contrato Enterprise vigente: una organización con contrato
--    activo (organization_contracts) o con una suscripción plan_enterprise vigente recibe el derecho; al vencer, lo pierde.
--  * Se mantiene una fila organization_module_subscriptions con source='included' (valor ya previsto por el esquema) para que
--    commercial_recompute_entitlements la conserve, MÁS la fila de derecho directa.
--  * La sincronización NO llama a commercial_recompute_entitlements: esa función desactiva todo derecho que no provenga de una
--    suscripción (por ejemplo Desempeño 360° o los derechos internos del propietario). Aquí solo se toca la clave internal_missions.
--  * commercial_audit_log es append-only: el rollback no puede borrar sus filas.
-- Requiere 20261107090000 (catálogo comercial). El acceso real sigue exigiendo además CODEZERO_INTERNAL_MISSIONS=1.

do $guard$
begin
 if to_regclass('public.commercial_modules') is null or to_regclass('public.organization_module_entitlements') is null
  or to_regclass('public.organization_contracts') is null or to_regprocedure('codezero_private.org_module_access(uuid,uuid,text)') is null
 then raise exception 'COMMERCIAL_MODULES_NOT_INSTALLED'; end if;
end $guard$;

insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,catalog_version)
values('internal_missions','company','module','included:enterprise-base',false,'{internal_missions}','commercial-2026-11-03')
on conflict(key) do nothing;

create function codezero_private.sync_included_enterprise_base(p_org uuid,p_actor text) returns void language plpgsql security definer set search_path='' as $$
declare v_end timestamptz; v_contract timestamptz; v_before jsonb; v_changed boolean:=false;
begin
 if p_org is null or not exists(select 1 from public.organizations where id=p_org) then return; end if;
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
  -- Solo se retira el derecho que esta inclusión concedió (todas sus fuentes son esta inclusión, también tras un recompute);
  -- un derecho concedido por otra vía no se toca.
  update public.organization_module_entitlements set active=false,updated_at=now()
   where organization_id=p_org and entitlement_key='internal_missions' and active
    and sources <@ array['included:enterprise-base','internal_missions:included'];
  if found then insert into public.commercial_audit_log(organization_id,actor,action,subject,before)
   values(p_org,p_actor,'entitlement_revoked','internal_missions',v_before); end if;
 end if;
end $$;

create function codezero_private.included_enterprise_base_from_subscription() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.module_key='plan_enterprise' then perform codezero_private.sync_included_enterprise_base(new.organization_id,'system:enterprise-base-subscription'); end if;
 return new;
end $$;
create function codezero_private.included_enterprise_base_from_contract() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform codezero_private.sync_included_enterprise_base(new.organization_id,'system:enterprise-base-contract');
 return new;
end $$;
create trigger included_enterprise_base_subscription after insert or update of status,current_period_end,grace_until on public.organization_module_subscriptions
 for each row execute function codezero_private.included_enterprise_base_from_subscription();
create trigger included_enterprise_base_contract after insert or update of active,valid_until on public.organization_contracts
 for each row execute function codezero_private.included_enterprise_base_from_contract();

revoke all on function codezero_private.sync_included_enterprise_base(uuid,text),codezero_private.included_enterprise_base_from_subscription(),
 codezero_private.included_enterprise_base_from_contract() from public,anon,authenticated;
grant execute on function codezero_private.sync_included_enterprise_base(uuid,text) to service_role;

-- Alta inicial para las organizaciones que hoy tienen Enterprise vigente (incluida la organización interna del propietario).
select codezero_private.sync_included_enterprise_base(o.id,'system:enterprise-base-backfill')
from public.organizations o
where exists(select 1 from public.organization_contracts c where c.organization_id=o.id and c.active and c.valid_until>now())
   or exists(select 1 from public.organization_module_subscriptions s where s.organization_id=o.id and s.module_key='plan_enterprise'
        and ((s.status in ('active','trialing') and s.current_period_end>now()) or (s.status='past_due' and s.grace_until>now())));
