begin;
-- Extend the existing catalog; do not rewrite legacy products, prices or contracts.
alter table public.addons add column suite_managed boolean not null default false,
 add column description text not null default '' check(length(description)<=1200),
 add column entry_path text check(entry_path ~ '^/[A-Za-z0-9/_?=&.%-]*$' and length(entry_path)<=200 and entry_path not like '%..%' and entry_path not like '//%'),
 add column audience text not null default 'individual' check(audience in ('individual','organization','both'));
alter table public.account_addons add column grant_source text not null default 'legacy' check(grant_source in ('legacy','manual','stripe'));
create table public.addon_module_features(
 addon_key text not null references public.addons(key),
 feature_key text not null check(feature_key ~ '^[a-z][a-z0-9_.]{1,79}$'),
 primary key(addon_key,feature_key)
);
create index addon_module_features_feature_idx on public.addon_module_features(feature_key,addon_key);
create table public.plan_addon_inclusions(
 plan_name text not null references public.plans(name),addon_key text not null references public.addons(key),
 primary key(plan_name,addon_key)
);
create index plan_addon_inclusions_addon_idx on public.plan_addon_inclusions(addon_key);
create table public.organization_addons(
 organization_id uuid not null references public.organizations(id) on delete cascade,
 addon_key text not null references public.addons(key),
 status text not null check(status in ('active','inactive','past_due','canceled')),
 seat_limit integer not null check(seat_limit between 1 and 10000),
 valid_until timestamptz not null,grant_source text not null check(grant_source in ('manual','stripe')),
 stripe_subscription_id text,stripe_customer_id text,stripe_price_id text,
 updated_at timestamptz not null default now(),primary key(organization_id,addon_key)
);
create index organization_addons_key_idx on public.organization_addons(addon_key);
create unique index organization_addons_stripe_idx on public.organization_addons(stripe_subscription_id,addon_key) where stripe_subscription_id is not null;
create table public.organization_addon_seats(
 organization_id uuid not null,addon_key text not null,user_id uuid not null references public.profiles(id) on delete cascade,
 assigned_at timestamptz not null default now(),
 primary key(organization_id,addon_key,user_id),
 foreign key(organization_id,addon_key) references public.organization_addons(organization_id,addon_key) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index organization_addon_seats_user_idx on public.organization_addon_seats(user_id,organization_id);
create table public.suite_module_audit(
 request_id uuid primary key,actor_id uuid not null references public.profiles(id),
 command jsonb not null,previous jsonb,result jsonb not null,created_at timestamptz not null default now()
);
create index suite_module_audit_actor_idx on public.suite_module_audit(actor_id,created_at desc);
-- No implicit new plan inclusions: owner's explicit commands configure them.
do $$declare t text;begin
 foreach t in array array['addon_module_features','plan_addon_inclusions','organization_addons','organization_addon_seats','suite_module_audit'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end$$;
grant select on public.addon_module_features,public.plan_addon_inclusions,public.organization_addons,public.organization_addon_seats to authenticated;
create policy module_features_read on public.addon_module_features for select to authenticated using(exists(select 1 from public.profiles where id=(select auth.uid()) and status='active'));
create policy plan_addons_read on public.plan_addon_inclusions for select to authenticated using(exists(select 1 from public.profiles where id=(select auth.uid()) and status='active'));
create policy organization_addons_read on public.organization_addons for select to authenticated using(exists(
 select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id join public.profiles p on p.id=m.user_id
 where m.organization_id=organization_addons.organization_id and m.user_id=(select auth.uid()) and m.active and o.active and p.status='active'));
create policy addon_seats_read on public.organization_addon_seats for select to authenticated using(exists(
 select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id join public.profiles p on p.id=m.user_id
 where m.organization_id=organization_addon_seats.organization_id and m.user_id=(select auth.uid()) and m.active and o.active and p.status='active'
 and (organization_addon_seats.user_id=m.user_id or m.role in ('owner','admin'))));

create function public.suite_module_access(p_actor uuid,p_feature text,p_org uuid default null)
returns boolean language plpgsql stable security invoker set search_path='' as $$
declare personal_plan text;
begin
 select plan_name into personal_plan from public.profiles where id=p_actor and status='active';
 if not found or p_feature is null then return false;end if;
 if p_org is null then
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
 return exists(select 1 from public.organization_addons a join public.organization_addon_seats s using(organization_id,addon_key) join public.addons c on c.key=a.addon_key
  where a.organization_id=p_org and s.user_id=p_actor and a.status='active' and a.valid_until>now()
  and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)))
 or exists(select 1 from public.organization_contracts k join public.plan_addon_inclusions i on i.plan_name=k.plan_name join public.addons c on c.key=i.addon_key
  where k.organization_id=p_org and c.audience<>'individual' and k.active and k.valid_until>now()
  and k.seat_limit>=(select count(*) from public.organization_memberships m where m.organization_id=p_org and m.active)
  and (c.key=p_feature or c.entitlement_key=p_feature or exists(select 1 from public.addon_module_features f where f.addon_key=c.key and f.feature_key=p_feature)));
end$$;

create function public.suite_save_product(p_actor uuid,p_request uuid,p_product jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare previous jsonb;result jsonb;cmd jsonb;replay public.suite_module_audit;f text;v_key text;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active') then raise exception 'FORBIDDEN';end if;
 cmd:=jsonb_build_object('action','product','product',p_product);
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into replay from public.suite_module_audit where request_id=p_request;
 if found then if replay.actor_id<>p_actor or replay.command<>cmd then raise exception 'IDEMPOTENCY_CONFLICT';end if;return replay.result;end if;
 v_key:=p_product->>'key';
 if v_key is null or v_key !~ '^[a-z][a-z0-9_]{1,63}$' or coalesce(jsonb_typeof(p_product->'features'),'')<>'array' or coalesce(p_product->>'entitlement_key','') !~ '^[a-z][a-z0-9_.]{1,79}$' or jsonb_array_length(p_product->'features') not between 1 and 30 then raise exception 'INVALID_PRODUCT';end if;
 perform pg_advisory_xact_lock(hashtextextended('suite-product:'||v_key,0));
 select to_jsonb(a) into previous from public.addons a where a.key=v_key for update;
 if previous is not null and not (previous->>'suite_managed')::boolean then raise exception 'LEGACY_PRODUCT_READ_ONLY';end if;
 -- Entitlement meaning and billing kind are immutable once a managed product exists.
 if previous is not null and (previous->>'entitlement_key'<>p_product->>'entitlement_key' or previous->>'billing_type'<>p_product->>'billing_type') then raise exception 'PRODUCT_IDENTITY_IMMUTABLE';end if;
 insert into public.addons(key,label,billing_type,entitlement_key,status,suite_managed,description,entry_path,audience)
 values(v_key,p_product->>'label',p_product->>'billing_type',p_product->>'entitlement_key',p_product->>'status',true,p_product->>'description',p_product->>'entry_path',p_product->>'audience')
 on conflict(key) do update set label=excluded.label,status=excluded.status,description=excluded.description,entry_path=excluded.entry_path,audience=excluded.audience;
 if previous is not null and exists(select 1 from public.account_addons where catalog_key=v_key or addon_key=v_key union all select 1 from public.organization_addons where addon_key=v_key union all select 1 from public.plan_addon_inclusions where addon_key=v_key) then
  if previous->>'audience'<>p_product->>'audience' then raise exception 'CONTRACTED_FEATURES_IMMUTABLE';end if;
  if (select coalesce(jsonb_agg(feature_key order by feature_key),'[]'::jsonb) from public.addon_module_features where addon_key=v_key)<>(select jsonb_agg(value order by value) from jsonb_array_elements_text(p_product->'features')) then raise exception 'CONTRACTED_FEATURES_IMMUTABLE';end if;
 end if;
 delete from public.addon_module_features where addon_key=v_key;
 for f in select distinct value from jsonb_array_elements_text(p_product->'features') loop
  insert into public.addon_module_features values(v_key,f);
 end loop;
 result:=jsonb_build_object('key',v_key,'saved',true);
 insert into public.suite_module_audit values(p_request,p_actor,cmd,previous,result,now());return result;
end$$;

create function public.suite_grant_module(p_actor uuid,p_request uuid,p_key text,p_user uuid,p_org uuid,p_seats integer,p_until timestamptz,p_revoke boolean,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare previous jsonb;result jsonb;cmd jsonb;replay public.suite_module_audit;product public.addons;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active') then raise exception 'FORBIDDEN';end if;
 cmd:=jsonb_build_object('action','grant','key',p_key,'user',p_user,'org',p_org,'seats',p_seats,'until',p_until,'revoke',p_revoke,'reason',p_reason);
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into replay from public.suite_module_audit where request_id=p_request;
 if found then if replay.actor_id<>p_actor or replay.command<>cmd then raise exception 'IDEMPOTENCY_CONFLICT';end if;return replay.result;end if;
 if p_reason is null or length(trim(p_reason)) not between 3 and 500 or (p_user is null)=(p_org is null) or p_revoke is null or p_seats is null or p_seats not between 1 and 10000 or (not p_revoke and (p_until is null or p_until<=now())) then raise exception 'INVALID_GRANT';end if;
 perform pg_advisory_xact_lock(hashtextextended('suite-product:'||p_key,0));
 select * into product from public.addons where key=p_key;
 if not found or (not p_revoke and product.status<>'active') then raise exception 'MODULE_UNAVAILABLE';end if;
 perform pg_advisory_xact_lock(hashtextextended('suite-grant:'||coalesce(p_user,p_org)::text||':'||p_key,0));
 if p_user is not null then
  if p_seats<>1 or product.audience='organization' or not exists(select 1 from public.profiles where id=p_user and (p_revoke or status='active')) then raise exception 'INVALID_ACCOUNT';end if;
  select to_jsonb(a) into previous from public.account_addons a where user_id=p_user and addon_key=p_key for update;
  if previous is not null and (previous->>'grant_source'<>'manual' or previous->>'stripe_subscription_id' is not null) then raise exception 'EXISTING_CONTRACT_PRESERVED';end if;
  if p_revoke then update public.account_addons set status='inactive',paid_until=now(),updated_at=now() where user_id=p_user and addon_key=p_key;
  else insert into public.account_addons(user_id,addon_key,catalog_key,status,grant_source,paid_until) values(p_user,p_key,p_key,'active','manual',p_until)
   on conflict(user_id,addon_key) do update set status='active',paid_until=excluded.paid_until,updated_at=now();end if;
 else
  if product.audience='individual' or not exists(select 1 from public.organizations where id=p_org and (p_revoke or active)) then raise exception 'INVALID_ORGANIZATION';end if;
  select to_jsonb(a) into previous from public.organization_addons a where organization_id=p_org and addon_key=p_key for update;
  if previous is not null and (previous->>'grant_source'<>'manual' or previous->>'stripe_subscription_id' is not null) then raise exception 'EXISTING_CONTRACT_PRESERVED';end if;
  if not p_revoke and p_seats<(select count(*) from public.organization_addon_seats where organization_id=p_org and addon_key=p_key) then raise exception 'SEATS_ASSIGNED';end if;
  if p_revoke then update public.organization_addons set status='inactive',valid_until=now(),updated_at=now() where organization_id=p_org and addon_key=p_key;
  else insert into public.organization_addons(organization_id,addon_key,status,seat_limit,valid_until,grant_source) values(p_org,p_key,'active',p_seats,p_until,'manual')
   on conflict(organization_id,addon_key) do update set status='active',seat_limit=excluded.seat_limit,valid_until=excluded.valid_until,updated_at=now();end if;
 end if;
 result:=jsonb_build_object('saved',true,'revoked',p_revoke);
 insert into public.suite_module_audit values(p_request,p_actor,cmd,previous,result,now());return result;
end$$;

create function public.suite_assign_module_seat(p_actor uuid,p_request uuid,p_org uuid,p_key text,p_user uuid,p_assign boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare license public.organization_addons;cmd jsonb;result jsonb;replay public.suite_module_audit;
begin
 if not exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin') and o.active and p.status='active') then raise exception 'FORBIDDEN';end if;
 cmd:=jsonb_build_object('action','seat','org',p_org,'key',p_key,'user',p_user,'assign',p_assign);
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into replay from public.suite_module_audit where request_id=p_request;
 if found then if replay.actor_id<>p_actor or replay.command<>cmd then raise exception 'IDEMPOTENCY_CONFLICT';end if;return replay.result;end if;
 -- Same lock as owner seat-limit changes; prevents overbooking or shrinking below assignments.
 perform pg_advisory_xact_lock(hashtextextended('suite-grant:'||p_org::text||':'||p_key,0));
 select * into license from public.organization_addons where organization_id=p_org and addon_key=p_key for update;
 if not found or p_assign is null or p_user is null then raise exception 'LICENSE_UNAVAILABLE';end if;
 if p_assign then
  if license.status<>'active' or license.valid_until<=now() then raise exception 'LICENSE_UNAVAILABLE';end if;
  if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_user and m.active and p.status='active') then raise exception 'MEMBER_UNAVAILABLE';end if;
  if not exists(select 1 from public.organization_addon_seats where organization_id=p_org and addon_key=p_key and user_id=p_user) then
   if (select count(*) from public.organization_addon_seats where organization_id=p_org and addon_key=p_key)>=license.seat_limit then raise exception 'SEAT_LIMIT_REACHED';end if;
   insert into public.organization_addon_seats(organization_id,addon_key,user_id) values(p_org,p_key,p_user);
  end if;
 else delete from public.organization_addon_seats where organization_id=p_org and addon_key=p_key and user_id=p_user;end if;
 result:=jsonb_build_object('saved',true,'assigned',p_assign);
 insert into public.suite_module_audit values(p_request,p_actor,cmd,null,result,now());return result;
end$$;

create function public.suite_set_plan_module(p_actor uuid,p_request uuid,p_plan text,p_key text,p_include boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare cmd jsonb;replay public.suite_module_audit;result jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active') then raise exception 'FORBIDDEN';end if;
 cmd:=jsonb_build_object('action','plan','plan',p_plan,'key',p_key,'include',p_include);
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into replay from public.suite_module_audit where request_id=p_request;
 if found then if replay.actor_id<>p_actor or replay.command<>cmd then raise exception 'IDEMPOTENCY_CONFLICT';end if;return replay.result;end if;
 perform pg_advisory_xact_lock(hashtextextended('suite-product:'||p_key,0));
 if not exists(select 1 from public.plans where name=p_plan) then raise exception 'INVALID_PLAN';end if;
 if p_include is null or not exists(select 1 from public.addons where key=p_key and suite_managed and status='active') then raise exception 'MODULE_UNAVAILABLE';end if;
 -- Existing plans keep their existing conditions. Only new inclusions are added here;
 -- removing one while subscribers/contracts exist requires a separately reviewed migration.
 if not p_include and (exists(select 1 from public.profiles where plan_name=p_plan and status='active') or exists(select 1 from public.organization_contracts where plan_name=p_plan and active and valid_until>now())) then raise exception 'ACTIVE_CONTRACTS_PRESERVED';end if;
 if p_include then insert into public.plan_addon_inclusions values(p_plan,p_key) on conflict do nothing;
 else delete from public.plan_addon_inclusions where plan_name=p_plan and addon_key=p_key;end if;
 result:=jsonb_build_object('saved',true);
 insert into public.suite_module_audit values(p_request,p_actor,cmd,null,result,now());return result;
end$$;
revoke all on function public.suite_module_access(uuid,text,uuid),public.suite_save_product(uuid,uuid,jsonb),public.suite_grant_module(uuid,uuid,text,uuid,uuid,integer,timestamptz,boolean,text),public.suite_assign_module_seat(uuid,uuid,uuid,text,uuid,boolean),public.suite_set_plan_module(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.suite_module_access(uuid,text,uuid),public.suite_save_product(uuid,uuid,jsonb),public.suite_grant_module(uuid,uuid,text,uuid,uuid,integer,timestamptz,boolean,text),public.suite_assign_module_seat(uuid,uuid,uuid,text,uuid,boolean),public.suite_set_plan_module(uuid,uuid,text,text,boolean) to service_role;
commit;
