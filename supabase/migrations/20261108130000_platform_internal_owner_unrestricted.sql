-- Garciloga platform owner's internal company, not a commercial Free tenant.
-- This migration is deliberately locked to the registered Garciloga Free UUID
-- and its EXISTING, verified platform owner; it does not grant rights by name alone.
-- No Stripe customer, checkout, invoice, payment or subscription is created.
create table if not exists public.platform_internal_organizations(
 organization_id uuid primary key references public.organizations(id) on delete restrict,
 platform_owner_id uuid not null unique references auth.users(id) on delete restrict,
 internal_key text not null unique check(internal_key='garciloga_platform'),
 enabled boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.platform_internal_organizations enable row level security;
revoke all on public.platform_internal_organizations from public,anon,authenticated;
grant select,insert,update,delete on public.platform_internal_organizations to service_role;

create or replace function codezero_private.platform_internal_org(p_org uuid)
returns boolean language sql stable security definer set search_path to '' as $function$
 select exists(
  select 1 from public.platform_internal_organizations i
  join public.organizations o on o.id=i.organization_id and o.active
  join public.profiles p on p.id=i.platform_owner_id and p.status='active' and p.role='owner'
  join auth.users u on u.id=p.id and u.email_confirmed_at is not null
  where i.organization_id=p_org and i.internal_key='garciloga_platform' and i.enabled
 );
$function$;
revoke all on function codezero_private.platform_internal_org(uuid) from public,anon,authenticated;
grant execute on function codezero_private.platform_internal_org(uuid) to service_role,authenticated;

-- Preserve the normal platform owner exclusion for EVERY other company.
CREATE OR REPLACE FUNCTION codezero_private.exclude_platform_owner_member()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.profiles where id=new.user_id and role='owner')
    and not exists(
      select 1 from public.platform_internal_organizations i
       where i.organization_id=new.organization_id and i.platform_owner_id=new.user_id
       and i.enabled and codezero_private.platform_internal_org(new.organization_id)
    ) then raise exception 'PLATFORM_OWNER_PRIVATE';end if;return new;
end $function$;


-- Paid seat limits apply normally everywhere except the verified internal company.
CREATE OR REPLACE FUNCTION codezero_private.enforce_company_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare seats integer; occupied integer;
begin
 if codezero_private.platform_internal_org(new.organization_id) then return new;end if;
 if new.active and (TG_OP='INSERT' or not old.active) then
 perform 1 from public.organizations where id=new.organization_id for update;
 select seat_limit into seats from public.organization_contracts where organization_id=new.organization_id and active and valid_until>now();
 if seats is not null then
 occupied=public.company_seat_usage(new.organization_id);
 if exists(select 1 from public.organization_invitations i where i.organization_id=new.organization_id and i.email=codezero_private.company_verified_email(new.user_id) and i.accepted_at is null and i.revoked_at is null and i.expires_at>now()) then occupied=occupied-1;end if;
 if occupied>=seats then raise exception 'SEAT_LIMIT';end if;
 else raise exception 'NO_ACTIVE_CONTRACT';end if;
 end if;return new;
end $function$;


-- Published product entitlements are granted to ACTIVE organization members
-- without any Stripe subscriptions; ordinary tenants retain their normal gates.
CREATE OR REPLACE FUNCTION codezero_private.org_module_access(p_org uuid, p_user uuid, p_entitlement text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select codezero_private.commercial_member(p_org,p_user) and (codezero_private.platform_internal_org(p_org) or exists(
  select 1 from public.organization_module_entitlements e
  where e.organization_id=p_org and e.entitlement_key=p_entitlement and e.active and e.valid_until>now()
   and (e.seat_limit=0 or exists(select 1 from public.organization_module_seats s
        where s.organization_id=p_org and s.entitlement_key=p_entitlement and s.user_id=p_user))))
$function$;


-- Personal platform owner and company feature access are also allowed here,
-- but neither rule confers access to unrelated tenants.
CREATE OR REPLACE FUNCTION public.suite_module_access(p_actor uuid, p_feature text, p_org uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare personal_plan text;
begin
 select plan_name into personal_plan from public.profiles where id=p_actor and status='active';
 if not found or p_feature is null then return false;end if;
 if p_org is null then
  if exists(select 1 from public.organization_memberships m
     where m.user_id=p_actor and m.active and m.role='owner'
       and codezero_private.platform_internal_org(m.organization_id))
     and exists(select 1 from public.addons c where c.audience<>'organization'
       and (c.key=p_feature or c.entitlement_key=p_feature
         or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)))
  then return true;end if;
  return exists(select 1 from public.account_addons a join public.addons c on c.key=coalesce(a.catalog_key,a.addon_key)
   where a.user_id=p_actor and a.status='active' and c.audience<>'organization'
   and ((a.paid_until is not null and a.paid_until>now()) or (a.paid_until is null and a.grant_source='legacy'))
   and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)))
  or exists(select 1 from public.plan_addon_inclusions i join public.addons c on c.key=i.addon_key where i.plan_name=personal_plan and c.audience<>'organization'
   and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)))
  -- Portable personal tools may use a company-assigned seat. This returns only
  -- the capability; organization data still require the explicit tenant branch.
  or exists(select 1 from public.organization_addons a join public.organization_addon_seats s using(organization_id,addon_key)
   join public.addons c on c.key=a.addon_key join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=s.user_id join public.organizations o on o.id=m.organization_id
   where s.user_id=p_actor and m.active and o.active and c.audience='both' and a.status='active' and a.valid_until>now()
   and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)));
 end if;
 if not exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active) then return false;end if;
 if codezero_private.platform_internal_org(p_org) then return true;end if;
 return exists(select 1 from public.organization_addons a join public.organization_addon_seats s using(organization_id,addon_key) join public.addons c on c.key=a.addon_key
  where a.organization_id=p_org and s.user_id=p_actor and a.status='active' and a.valid_until>now()
  and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)))
 or exists(select 1 from public.organization_contracts k join public.plan_addon_inclusions i on i.plan_name=k.plan_name join public.addons c on c.key=i.addon_key
  where k.organization_id=p_org and c.audience<>'individual' and k.active and k.valid_until>now()
  and k.seat_limit>=(select count(*) from public.organization_memberships m where m.organization_id=p_org and m.active)
  and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)));
end$function$;


-- Do not let contract-editing RPCs accidentally downgrade or bill Garciloga.
CREATE OR REPLACE FUNCTION public.set_company_contract(p_actor uuid, p_org uuid, p_reference text, p_seats integer, p_plan text, p_until timestamp with time zone, p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if codezero_private.platform_internal_org(p_org) then raise exception 'INTERNAL_ORG_NO_CHARGE';end if;
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 perform 1 from public.organizations where id=p_org for update;if not found then raise exception 'UNKNOWN_COMPANY';end if;
 if p_seats<public.company_seat_usage(p_org) or p_until<=now() then raise exception 'INVALID_CAPACITY';end if;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by) values(p_org,trim(p_reference),p_seats,p_plan,p_until,p_active,p_actor)
 on conflict(organization_id) do update set reference=excluded.reference,seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,valid_until=excluded.valid_until,active=excluded.active,recorded_by=p_actor,updated_at=now();
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'contract_updated',jsonb_build_object('reference',p_reference,'seats',p_seats,'active',p_active));
end $function$;

-- Periodic commercial recomputation must not erase complimentary internal rights.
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



do $convert$
declare o public.free_organizations%rowtype;
        owner_verified boolean; owner_name text; v_policy uuid;
begin
 select * into o from public.free_organizations
  where id='028b4041-8f7b-4065-bce1-8522df021fba'::uuid for update;
 -- Fresh/non-production databases (disposable replays, QA) do not contain Garciloga's own
 -- organization: skip the data conversion only; schema objects above still apply. Production
 -- already ran this migration with the row present.
 if o.id is null then raise notice 'INTERNAL_GARCILOGA_SOURCE_NOT_FOUND: conversion skipped'; return; end if;
 select p.status='active' and p.role='owner' and u.email_confirmed_at is not null,
    left(coalesce(nullif(btrim(p.full_name),''),'Propietario'),120)
 into owner_verified,owner_name from public.profiles p
 join auth.users u on u.id=p.id where p.id=o.owner_id;
 if not coalesce(owner_verified,false) then raise exception 'INTERNAL_OWNER_NOT_VERIFIED';end if;
 if o.name<>'Garciloga' then raise exception 'INTERNAL_GARCILOGA_NAME_MISMATCH';end if;
 if exists(select 1 from public.platform_internal_organizations i
     where i.organization_id<>o.id or i.platform_owner_id<>o.owner_id) then
   raise exception 'ANOTHER_INTERNAL_ORGANIZATION_EXISTS';
 end if;

 -- Converting a Free organization keeps the exact UUID, participants,
 -- invitation links and historical work sessions.
 if o.active then
   if exists(select 1 from public.organizations where id=o.id) then
    raise exception 'ORG_UUID_ALREADY_IN_USE';end if;
   insert into public.organizations(id,name) values(o.id,o.name);
 end if;
 if not exists(select 1 from public.organizations where id=o.id and active) then
   raise exception 'INTERNAL_ORGANIZATION_NOT_ACTIVE';end if;
 insert into public.platform_internal_organizations(organization_id,platform_owner_id,internal_key)
 values(o.id,o.owner_id,'garciloga_platform')
 on conflict (organization_id) do update
   set enabled=true
   where public.platform_internal_organizations.platform_owner_id=excluded.platform_owner_id;

 insert into public.organization_contracts(
 organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 values(o.id,'GARCILOGA-PLATFORM-INTERNAL-NO-CHARGE',100000,'enterprise','2099-12-31T23:59:59Z',true,o.owner_id)
 on conflict (organization_id) do update
  set plan_name='enterprise',seat_limit=100000,valid_until='2099-12-31T23:59:59Z',
    active=true,reference='GARCILOGA-PLATFORM-INTERNAL-NO-CHARGE',recorded_by=o.owner_id;

 insert into public.organization_memberships(organization_id,user_id,display_name,role)
 select o.id,m.user_id,m.display_name,
   case when m.user_id=o.owner_id then 'owner' else 'learner' end
 from public.free_organization_memberships m where m.organization_id=o.id
 on conflict (organization_id,user_id) do update
  set role=excluded.role,active=true;
 if not exists(select 1 from public.organization_memberships
  where organization_id=o.id and user_id=o.owner_id and active and role='owner')
 then raise exception 'INTERNAL_OWNER_MEMBERSHIP_MISSING';end if;

 insert into public.organization_invitations(id,organization_id,email,role,created_by,expires_at)
 select i.id,o.id,i.email,'learner',i.invited_by,i.expires_at
 from public.free_organization_invitations i where i.organization_id=o.id
   and i.accepted_at is null and i.revoked_at is null and i.expires_at>now()
 on conflict(id) do nothing;
 perform public.rebuild_organization_access(o.id);
 update public.free_organizations
  set active=false,upgraded_at=coalesce(upgraded_at,now()),
      upgraded_organization_id=o.id,upgrade_checkout_expires_at=null
  where id=o.id;
 insert into public.free_organization_audit(organization_id,actor_id,action)
 values(o.id,o.owner_id,'internal_complimentary_enterprise_conversion');

 -- Full enterprise capability for the internal company; never a Stripe source.
 insert into public.organization_module_entitlements(
 organization_id,entitlement_key,seat_limit,valid_until,active,sources)
 select distinct o.id,m.entitlement_key,0,'2099-12-31T23:59:59Z'::timestamptz,true,
    array['platform_internal_no_charge']::text[]
 from (
   select unnest(c.entitlement_keys) as entitlement_key
    from public.commercial_modules c where c.active
   union select 'plan_enterprise'
   union select 'company_workspace'
   union select 'time_tracking'
   union select 'performance_reviews'
 ) m
 on conflict(organization_id,entitlement_key) do update
 set active=true,seat_limit=0,valid_until=excluded.valid_until,sources=excluded.sources,
 updated_at=now();

 insert into public.business_module_entitlements(
 organization_id,operations_enabled,intelligence_enabled,approved_at,approved_by,note)
 values(o.id,true,true,now(),o.owner_id,'Operación interna de Garciloga sin cargos Stripe')
 on conflict (organization_id) do update
 set operations_enabled=true,intelligence_enabled=true,approved_at=now(),
 approved_by=o.owner_id,note=excluded.note,updated_at=now();

 -- The profile remains Enterprise. The account_entitlements projection below
 -- is the authority for limits; it is a VIEW, not an updatable table.
 update public.profiles set plan_name='enterprise'
 where id=o.owner_id and role='owner' and status='active';

 -- Enable the actual enterprise time-tracking profile without inventing pay,
 -- salary, biometric evidence, schedules or past attendance.
 insert into public.tt_organization_settings(organization_id,default_timezone,currency)
 values(o.id,'America/Mexico_City','MXN') on conflict(organization_id) do nothing;
 insert into public.tt_employees(organization_id,user_id,employee_number,
   display_name,timezone,active)
 values(o.id,o.owner_id,'GARCILOGA-OWNER',owner_name,'America/Mexico_City',true)
 on conflict (organization_id,user_id) do nothing;
 if not exists(select 1 from public.tt_policy_assignments
       where organization_id=o.id and level='ORGANIZATION') then
   insert into public.tt_attendance_policies(
     organization_id,name,base_preset,created_by)
   values(o.id,'Política de referencia · Garciloga','MX_LFT',o.owner_id)
   returning id into v_policy;
   insert into public.tt_policy_assignments(
     organization_id,policy_id,level,effective_from)
   values(o.id,v_policy,'ORGANIZATION',current_date);
 end if;
end $convert$;


-- account_entitlements is an aggregate VIEW of plan data, not a storage table.
-- Preserve its column interface but expose unlimited (-1) quotas only to the
-- authenticated, active platform founder of the sole internal organization.
create or replace view public.account_entitlements as
select p.id as user_id,
 case when founder.internal then 'enterprise'::text
  else codezero_private.effective_learning_plan(p.id) end as plan_name,
 case when founder.internal then (-1)::integer
  else coalesce(pl.exercise_limit,20) end as exercise_limit,
 case when founder.internal then (-1)::integer
  else coalesce(pl.exam_limit,1) end as exam_limit,
 case when founder.internal then (-1)::integer
  when p.plan_name='pro' or exists(select 1 from public.account_addons aa
    where aa.user_id=p.id and aa.addon_key='ai_tutor' and aa.status='active')
   then 100 else 0 end as ai_query_limit,
 case when founder.internal then (-1)::integer
  else coalesce(pl.project_limit,1) end as project_limit,
 jsonb_build_object('exercises',coalesce(u.exercises,0),
  'exams',coalesce(u.exams,0),
  'ai_queries',coalesce(u.ai_queries,0),
  'projects',coalesce(u.projects,0)) as usage
from public.profiles p
cross join lateral (
 select exists(
  select 1 from public.organization_memberships m
  where m.user_id=p.id and m.active and m.role='owner'
  and p.role='owner' and p.status='active'
  and codezero_private.platform_internal_org(m.organization_id)
 ) as internal
) founder
left join public.plans pl on pl.name=codezero_private.effective_learning_plan(p.id)
left join public.usage_monthly u on u.user_id=p.id
 and u.period_start=date_trunc('month',now())::date;
