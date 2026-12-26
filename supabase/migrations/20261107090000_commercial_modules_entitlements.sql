-- Contratación modular v1: catálogo persistente, ítems contratados, derechos por empresa,
-- asignación de asientos, auditoría append-only e idempotencia de eventos Stripe.
-- Aditiva: no modifica ni elimina tablas, contratos, precios ni suscripciones existentes.
-- Backfill = espejo de derechos ya vigentes (organization_contracts, talent_finance_subscriptions);
-- no crea cargos ni llama a Stripe.
begin;

create table public.commercial_modules (
 key text primary key check(key ~ '^[a-z][a-z0-9_]{1,62}$'),
 product text not null check(product in ('learning','company','talent','opportunities')),
 kind text not null check(kind in ('base','module','addon','bundle','service')),
 flow text not null,
 seat_based boolean not null default false, -- true = cada usuario necesita asiento asignado; los límites legacy (contratos, Talent) siguen en sus tablas
 entitlement_keys text[] not null check(cardinality(entitlement_keys)>=1),
 active boolean not null default true,
 catalog_version text not null,
 created_at timestamptz not null default now()
);
comment on table public.commercial_modules is 'Espejo de lib/commercial-catalog.ts. Los precios viven en Stripe (lookup_key gc_<key>_<interval>) y en las fuentes aprobadas; aquí no hay importes.';

-- Ítem contratado por empresa. El precio queda congelado (price_id + unit_amount) al confirmarse.
create table public.organization_module_subscriptions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 module_key text not null references public.commercial_modules(key),
 source text not null check(source in ('stripe','contract','legacy_mirror','included')),
 status text not null check(status in ('incomplete','trialing','active','past_due','unpaid','canceled','incomplete_expired','paused','expired')),
 quantity integer not null default 1 check(quantity between 1 and 100000),
 stripe_customer_id text, stripe_subscription_id text, stripe_item_id text unique,
 stripe_price_id text, unit_amount_cents bigint check(unit_amount_cents>=0), currency text,
 current_period_end timestamptz not null,
 grace_until timestamptz,
 cancel_at_period_end boolean not null default false,
 livemode boolean not null default false,
 last_event_created bigint not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(organization_id,module_key,source)
);
create index org_module_subs_org_idx on public.organization_module_subscriptions(organization_id);
create index org_module_subs_sub_idx on public.organization_module_subscriptions(stripe_subscription_id) where stripe_subscription_id is not null;

-- Derechos efectivos (derivados; solo los escribe commercial_recompute_entitlements).
create table public.organization_module_entitlements (
 organization_id uuid not null references public.organizations(id),
 entitlement_key text not null check(entitlement_key ~ '^[a-z][a-z0-9_]{1,62}$'),
 seat_limit integer not null default 0 check(seat_limit between 0 and 100000), -- 0 = no limitado por asiento (toda la empresa)
 valid_until timestamptz not null,
 active boolean not null default true,
 sources text[] not null,
 updated_at timestamptz not null default now(),
 primary key(organization_id,entitlement_key)
);

create table public.organization_module_seats (
 organization_id uuid not null,
 entitlement_key text not null,
 user_id uuid not null,
 assigned_by uuid not null,
 assigned_at timestamptz not null default now(),
 primary key(organization_id,entitlement_key,user_id),
 foreign key(organization_id,entitlement_key) references public.organization_module_entitlements(organization_id,entitlement_key),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

create table public.commercial_audit_log (
 id bigint generated always as identity primary key,
 organization_id uuid,
 actor text not null,                 -- 'stripe:<event id>', 'user:<uuid>', 'system:<job>'
 action text not null,
 subject text not null,
 before jsonb, after jsonb,
 created_at timestamptz not null default now()
);
create index commercial_audit_org_idx on public.commercial_audit_log(organization_id,created_at desc);
create function codezero_private.commercial_audit_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'AUDIT_APPEND_ONLY'; end $$;
create trigger commercial_audit_no_update before update or delete on public.commercial_audit_log for each row execute function codezero_private.commercial_audit_immutable();

create table public.commercial_stripe_events (
 event_id text primary key check(event_id ~ '^evt_'),
 event_type text not null, livemode boolean not null,
 processed_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table public.commercial_modules enable row level security;
alter table public.organization_module_subscriptions enable row level security;
alter table public.organization_module_entitlements enable row level security;
alter table public.organization_module_seats enable row level security;
alter table public.commercial_audit_log enable row level security;
alter table public.commercial_stripe_events enable row level security;
revoke all on public.commercial_modules,public.organization_module_subscriptions,public.organization_module_entitlements,
 public.organization_module_seats,public.commercial_audit_log,public.commercial_stripe_events from public,anon,authenticated;
grant select on public.commercial_modules,public.organization_module_subscriptions,public.organization_module_entitlements,
 public.organization_module_seats,public.commercial_audit_log to authenticated;
grant all on public.commercial_modules,public.organization_module_subscriptions,public.organization_module_entitlements,
 public.organization_module_seats,public.commercial_audit_log,public.commercial_stripe_events to service_role;

create function codezero_private.commercial_member(p_org uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
  join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_user and m.active and o.active and p.status='active')
$$;
create function codezero_private.commercial_admin(p_org uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.commercial_member(p_org,p_user) and exists(select 1 from public.organization_memberships
  where organization_id=p_org and user_id=p_user and active and role in ('owner','admin'))
$$;
create function codezero_private.commercial_staff(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=p_user and status='active' and role in ('owner','admin'))
$$;
revoke all on function codezero_private.commercial_member(uuid,uuid),codezero_private.commercial_admin(uuid,uuid),codezero_private.commercial_staff(uuid) from public,anon;
grant usage on schema codezero_private to authenticated;
grant execute on function codezero_private.commercial_member(uuid,uuid),codezero_private.commercial_admin(uuid,uuid),codezero_private.commercial_staff(uuid) to authenticated,service_role;

create policy commercial_modules_read on public.commercial_modules for select to authenticated using(active);
create policy module_subs_admin_read on public.organization_module_subscriptions for select to authenticated
 using(codezero_private.commercial_admin(organization_id,(select auth.uid())) or codezero_private.commercial_staff((select auth.uid())));
create policy module_ent_member_read on public.organization_module_entitlements for select to authenticated
 using(codezero_private.commercial_member(organization_id,(select auth.uid())) or codezero_private.commercial_staff((select auth.uid())));
create policy module_seats_read on public.organization_module_seats for select to authenticated
 using(user_id=(select auth.uid()) and codezero_private.commercial_member(organization_id,user_id)
  or codezero_private.commercial_admin(organization_id,(select auth.uid())) or codezero_private.commercial_staff((select auth.uid())));
create policy commercial_audit_read on public.commercial_audit_log for select to authenticated
 using(organization_id is not null and codezero_private.commercial_admin(organization_id,(select auth.uid())) or codezero_private.commercial_staff((select auth.uid())));

-- ---------- Autorización ----------
-- Fuente única de verdad para "¿este usuario puede usar este módulo en esta empresa?".
create function codezero_private.org_module_access(p_org uuid,p_user uuid,p_entitlement text) returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.commercial_member(p_org,p_user) and exists(
  select 1 from public.organization_module_entitlements e
  where e.organization_id=p_org and e.entitlement_key=p_entitlement and e.active and e.valid_until>now()
   and (e.seat_limit=0 or exists(select 1 from public.organization_module_seats s
        where s.organization_id=p_org and s.entitlement_key=p_entitlement and s.user_id=p_user)))
$$;
revoke all on function codezero_private.org_module_access(uuid,uuid,text) from public,anon;
grant execute on function codezero_private.org_module_access(uuid,uuid,text) to authenticated,service_role;
-- Variante para el cliente: siempre evalúa al usuario autenticado (no se puede consultar a terceros).
create function public.has_module_access(p_org uuid,p_entitlement text) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(codezero_private.org_module_access(p_org,(select auth.uid()),p_entitlement),false)
$$;
revoke all on function public.has_module_access(uuid,text) from public,anon;
grant execute on function public.has_module_access(uuid,text) to authenticated,service_role;

-- Rol del usuario autenticado en la empresa ('admin' | 'member' | null). No permite consultar a terceros.
create function public.commercial_my_role(p_org uuid) returns text language sql stable security invoker set search_path='' as $$
 select case when codezero_private.commercial_admin(p_org,(select auth.uid())) then 'admin'
             when codezero_private.commercial_member(p_org,(select auth.uid())) then 'member' end
$$;
revoke all on function public.commercial_my_role(uuid) from public,anon;
grant execute on function public.commercial_my_role(uuid) to authenticated;

-- ---------- Recalcular derechos (activar / ajustar / retirar) ----------
create function public.commercial_recompute_entitlements(p_org uuid,p_actor text) returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0; before_row jsonb;
begin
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
end $$;

-- Aplica el estado confirmado de un ítem de Stripe (llamado solo desde el webhook verificado, service_role).
create function public.commercial_apply_stripe_item(p_event_id text,p_event_type text,p_event_created bigint,p_livemode boolean,
 p_org uuid,p_module text,p_status text,p_quantity int,p_customer text,p_subscription text,p_item text,p_price text,
 p_unit_amount bigint,p_currency text,p_period_end timestamptz,p_cancel_at_period_end boolean,p_grace_until timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare cur public.organization_module_subscriptions;
begin
 insert into public.commercial_stripe_events(event_id,event_type,livemode) values(p_event_id,p_event_type,p_livemode) on conflict do nothing;
 if not found then return 'duplicate'; end if;
 if not exists(select 1 from public.organizations where id=p_org) then raise exception 'UNKNOWN_ORGANIZATION'; end if;
 if not exists(select 1 from public.commercial_modules where key=p_module and active and flow='commercial-v1') then raise exception 'MODULE_NOT_COMMERCIAL_V1'; end if;
 select * into cur from public.organization_module_subscriptions where stripe_item_id=p_item for update;
 if cur.id is not null and (cur.organization_id<>p_org or cur.module_key<>p_module or cur.stripe_customer_id<>p_customer) then raise exception 'ITEM_OWNER_MISMATCH'; end if;
 if cur.id is not null and cur.last_event_created>p_event_created then return 'stale'; end if;
 insert into public.organization_module_subscriptions as s(organization_id,module_key,source,status,quantity,stripe_customer_id,stripe_subscription_id,stripe_item_id,
   stripe_price_id,unit_amount_cents,currency,current_period_end,grace_until,cancel_at_period_end,livemode,last_event_created)
 values(p_org,p_module,'stripe',p_status,p_quantity,p_customer,p_subscription,p_item,p_price,p_unit_amount,p_currency,p_period_end,p_grace_until,p_cancel_at_period_end,p_livemode,p_event_created)
 on conflict(stripe_item_id) do update set status=excluded.status,quantity=excluded.quantity,current_period_end=excluded.current_period_end,
   grace_until=excluded.grace_until,cancel_at_period_end=excluded.cancel_at_period_end,last_event_created=excluded.last_event_created,updated_at=now(),
   -- El precio congelado solo se reemplaza si Stripe confirma un price distinto (upgrade aceptado por el cliente).
   stripe_price_id=excluded.stripe_price_id,unit_amount_cents=excluded.unit_amount_cents,currency=excluded.currency;
 insert into public.commercial_audit_log(organization_id,actor,action,subject,before,after)
  values(p_org,'stripe:'||p_event_id,'subscription_item_'||p_status,p_module,to_jsonb(cur),
   jsonb_build_object('status',p_status,'quantity',p_quantity,'price',p_price,'period_end',p_period_end,'cancel_at_period_end',p_cancel_at_period_end));
 perform public.commercial_recompute_entitlements(p_org,'stripe:'||p_event_id);
 return 'applied';
end $$;

-- Asignación de asientos por administradores de la empresa (respetando el límite contratado).
create function public.commercial_assign_seat(p_org uuid,p_entitlement text,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); ent public.organization_module_entitlements; used int;
begin
 if actor is null then raise exception 'AUTH_REQUIRED'; end if;
 if not codezero_private.commercial_admin(p_org,actor) then raise exception 'FORBIDDEN'; end if;
 if not codezero_private.commercial_member(p_org,p_user) then raise exception 'NOT_A_MEMBER'; end if;
 select * into ent from public.organization_module_entitlements where organization_id=p_org and entitlement_key=p_entitlement and active and valid_until>now() for update;
 if ent.organization_id is null then raise exception 'NOT_CONTRACTED'; end if;
 if ent.seat_limit=0 then raise exception 'NOT_SEAT_BASED'; end if;
 select count(*) into used from public.organization_module_seats where organization_id=p_org and entitlement_key=p_entitlement;
 if exists(select 1 from public.organization_module_seats where organization_id=p_org and entitlement_key=p_entitlement and user_id=p_user) then return; end if;
 if used>=ent.seat_limit then raise exception 'SEAT_LIMIT_REACHED'; end if;
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values(p_org,p_entitlement,p_user,actor);
 insert into public.commercial_audit_log(organization_id,actor,action,subject,after) values(p_org,'user:'||actor,'seat_assigned',p_entitlement,jsonb_build_object('user_id',p_user));
end $$;
create function public.commercial_release_seat(p_org uuid,p_entitlement text,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid());
begin
 if actor is null then raise exception 'AUTH_REQUIRED'; end if;
 if not codezero_private.commercial_admin(p_org,actor) then raise exception 'FORBIDDEN'; end if;
 delete from public.organization_module_seats where organization_id=p_org and entitlement_key=p_entitlement and user_id=p_user;
 if found then insert into public.commercial_audit_log(organization_id,actor,action,subject,before) values(p_org,'user:'||actor,'seat_released',p_entitlement,jsonb_build_object('user_id',p_user)); end if;
end $$;

-- Expiraciones (cron): retira derechos vencidos aunque Stripe no envíe evento.
create function public.commercial_expire_entitlements() returns integer language plpgsql security definer set search_path='' as $$
declare o uuid; n int:=0;
begin
 for o in select distinct organization_id from public.organization_module_entitlements where active and valid_until<=now() loop
  n:=n+public.commercial_recompute_entitlements(o,'system:expiry');
 end loop;
 return n;
end $$;

-- Tablero comercial (staff) con vínculo CRM.
create function public.commercial_dashboard() returns table(organization_id uuid,organization_name text,crm_stage text,module_key text,status text,quantity int,
 unit_amount_cents bigint,currency text,current_period_end timestamptz,cancel_at_period_end boolean,source text) language plpgsql stable security definer set search_path='' as $$
begin
 if not codezero_private.commercial_staff((select auth.uid())) then raise exception 'FORBIDDEN'; end if;
 return query select s.organization_id,o.name,(select c.stage from public.crm_accounts c where c.organization_id=s.organization_id order by c.updated_at desc limit 1),
  s.module_key,s.status,s.quantity,s.unit_amount_cents,s.currency,s.current_period_end,s.cancel_at_period_end,s.source
 from public.organization_module_subscriptions s join public.organizations o on o.id=s.organization_id order by o.name,s.module_key;
end $$;

-- Sincronización CRM: una cuenta ganada se marca al activar el primer módulo pagado (nunca baja etapa ni toca 'lost').
create function codezero_private.commercial_crm_sync() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.source='stripe' and new.status='active' then
  update public.crm_accounts set stage='won',closed_at=coalesce(closed_at,now()),lost_reason=null,updated_at=now()
   where organization_id=new.organization_id and stage in ('lead','contacted','demo','proposal');
 end if;
 return new;
end $$;
create trigger commercial_crm_sync after insert or update of status on public.organization_module_subscriptions
 for each row execute function codezero_private.commercial_crm_sync();

revoke all on function public.commercial_recompute_entitlements(uuid,text),public.commercial_apply_stripe_item(text,text,bigint,boolean,uuid,text,text,int,text,text,text,text,bigint,text,timestamptz,boolean,timestamptz),
 public.commercial_expire_entitlements(),public.commercial_assign_seat(uuid,text,uuid),public.commercial_release_seat(uuid,text,uuid),public.commercial_dashboard(),
 codezero_private.commercial_crm_sync(),codezero_private.commercial_audit_immutable() from public,anon,authenticated;
grant execute on function public.commercial_recompute_entitlements(uuid,text),public.commercial_apply_stripe_item(text,text,bigint,boolean,uuid,text,text,int,text,text,text,text,bigint,text,timestamptz,boolean,timestamptz),
 public.commercial_expire_entitlements() to service_role;
grant execute on function public.commercial_assign_seat(uuid,text,uuid),public.commercial_release_seat(uuid,text,uuid),public.commercial_dashboard() to authenticated,service_role;

-- ---------- Catálogo semilla (sin importes) ----------
insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,catalog_version) values
 ('plan_free','learning','base','legacy:base-checkout',false,'{plan_free}','commercial-2026-11-03'),
 ('plan_starter','learning','base','legacy:base-checkout',false,'{plan_starter}','commercial-2026-11-03'),
 ('plan_pro','learning','base','legacy:base-checkout',false,'{plan_pro}','commercial-2026-11-03'),
 ('plan_enterprise','company','base','legacy:organization-contract',false,'{plan_enterprise,company_workspace}','commercial-2026-11-03'),
 ('company_seats','company','addon','legacy:company-seats',false,'{company_workspace}','commercial-2026-11-03'),
 ('technical_essential','learning','module','commercial-v1',false,'{technical_essential}','commercial-2026-11-03'),
 ('technical_complete','learning','module','commercial-v1',false,'{technical_complete}','commercial-2026-11-03'),
 ('technical_teams','learning','module','commercial-v1',true,'{technical_teams}','commercial-2026-11-03'),
 ('ai_tutor','learning','module','commercial-v1',false,'{ai_tutor}','commercial-2026-11-03'),
 ('route_customer_success','learning','module','commercial-v1',false,'{route_customer_success}','commercial-2026-11-03'),
 ('routes_three','learning','bundle','commercial-v1',false,'{route_bundle_three}','commercial-2026-11-03'),
 ('routes_all','learning','bundle','commercial-v1',false,'{route_customer_success,route_operations,route_qa,route_data_bi,route_product,route_management,route_solutions_integrations,route_enablement,route_growth}','commercial-2026-11-03'),
 ('ai_simulator','learning','module','commercial-v1',false,'{ai_simulator}','commercial-2026-11-03'),
 ('tool_labs','learning','module','commercial-v1',false,'{tool_labs}','commercial-2026-11-03'),
 ('opportunities','opportunities','addon','legacy:opportunities-v1',false,'{opportunities}','commercial-2026-11-03'),
 ('talent_desk','talent','bundle','legacy:talent-finance',false,'{talent_search,talent_assessment,talent_intelligence,talent_tier_desk}','commercial-2026-11-03'),
 ('talent_growth','talent','bundle','legacy:talent-finance',false,'{talent_search,talent_assessment,talent_intelligence,talent_tier_growth}','commercial-2026-11-03'),
 ('talent_scale','talent','bundle','legacy:talent-finance',false,'{talent_search,talent_assessment,talent_intelligence,talent_tier_scale}','commercial-2026-11-03');

-- ---------- Backfill: espejo de derechos vigentes (sin cargos, sin cambios de precio) ----------
insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,current_period_end)
select c.organization_id,'plan_enterprise','legacy_mirror',case when c.active and c.valid_until>now() then 'active' else 'expired' end,c.seat_limit,c.valid_until
from public.organization_contracts c
on conflict (organization_id,module_key,source) do nothing;

do $$ begin
 if to_regclass('public.talent_finance_subscriptions') is not null then
  execute $q$
   insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,stripe_customer_id,stripe_subscription_id,stripe_price_id,current_period_end,cancel_at_period_end)
   select t.organization_id,'talent_'||t.plan,'legacy_mirror',
     case when t.status in ('active','trialing','past_due','canceled','unpaid','incomplete','incomplete_expired','paused') then t.status else 'incomplete' end,
     1,t.stripe_customer_id,t.stripe_subscription_id,t.price_id,
     coalesce(to_timestamp(t.current_period_end),now()),t.cancel_at_period_end
   from public.talent_finance_subscriptions t
   on conflict (organization_id,module_key,source) do nothing $q$;
 end if;
end $$;

select public.commercial_recompute_entitlements(organization_id,'system:backfill-20261107')
from (select distinct organization_id from public.organization_module_subscriptions) o;

commit;
