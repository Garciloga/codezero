begin;
-- Settings: location edits, current-grant review, alert parameters and an immutable, trigger-based audit trail.
-- Only owner/admin with the module (inventory_setup_allowed) can change settings. Grants still cannot target owner/admin.
create table public.inventory_settings_audit (
 organization_id uuid not null, id uuid not null default gen_random_uuid(), actor_id uuid, entity text not null check(entity in ('grant','location','reorder','parameters')),
 scope text, target_id uuid, operation text not null check(operation in ('insert','update','delete')), before jsonb, after jsonb, created_at timestamptz not null default now(),
 primary key(organization_id,id)
);
create index inventory_settings_audit_idx on public.inventory_settings_audit(organization_id,created_at desc);
alter table public.inventory_settings_audit enable row level security;
revoke all on public.inventory_settings_audit from public,anon,authenticated;
create trigger inventory_settings_audit_immutable before update or delete on public.inventory_settings_audit for each row execute function codezero_private.inventory_reject_history_change();
create table public.inventory_settings (
 organization_id uuid not null, scope text not null check(scope in ('assets','operations')),
 expiry_alert_days integer not null default 30 check(expiry_alert_days between 1 and 90),
 warranty_alert_days integer not null default 30 check(warranty_alert_days between 1 and 180),
 maintenance_lead_days integer not null default 7 check(maintenance_lead_days between 0 and 90),
 updated_at timestamptz not null default now(), primary key(organization_id,scope)
);
alter table public.inventory_settings enable row level security;
revoke all on public.inventory_settings from public,anon,authenticated;
create function codezero_private.inventory_settings_audit_row() returns trigger language plpgsql security definer set search_path='' as $$
declare ent text:=tg_argv[0]; r jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end; b jsonb:=case when tg_op='INSERT' then null else to_jsonb(old) end; a jsonb:=case when tg_op='DELETE' then null else to_jsonb(new) end;
begin
 if tg_op='UPDATE' and b=a then return new;end if;
 insert into public.inventory_settings_audit(organization_id,actor_id,entity,scope,target_id,operation,before,after)
 values((r->>'organization_id')::uuid,auth.uid(),ent,r->>'scope',coalesce((r->>'location_id')::uuid,(r->>'id')::uuid),lower(tg_op),b,a);
 if tg_op='DELETE' then return old;end if;return new;
end $$;
revoke all on function codezero_private.inventory_settings_audit_row() from public,anon,authenticated,service_role;
create trigger inventory_grants_audit after insert or update or delete on public.inventory_location_grants for each row execute function codezero_private.inventory_settings_audit_row('grant');
create trigger inventory_locations_audit after update on public.inventory_locations for each row execute function codezero_private.inventory_settings_audit_row('location');
create trigger inventory_reorder_audit after insert or update or delete on public.inventory_reorder_policies for each row execute function codezero_private.inventory_settings_audit_row('reorder');
create trigger inventory_settings_audit_trg after insert or update on public.inventory_settings for each row execute function codezero_private.inventory_settings_audit_row('parameters');
create function codezero_private.inventory_settings_update(p_org uuid,p_request uuid,p_scope text,p_kind text,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); previous public.inventory_command_receipts%rowtype; envelope jsonb; answer jsonb; loc public.inventory_locations%rowtype; resp uuid; deputy uuid; nm text; act boolean; ref uuid;
begin
 if actor is null or p_request is null or jsonb_typeof(p_fields) is distinct from 'object' or p_kind is null or p_kind not in ('location_edit','parameters') then raise exception 'invalid settings' using errcode='22023';end if;
 if not codezero_private.inventory_setup_allowed(p_org,p_scope) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if p_kind='location_edit' and exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('location_id','name','responsible_user_id','deputy_user_id','contact_email','contact_phone','active'))
  or p_kind='parameters' and exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('expiry_alert_days','warranty_alert_days','maintenance_lead_days')) then raise exception 'invalid settings' using errcode='22023';end if;
 envelope:=jsonb_build_object('scope',p_scope,'kind',p_kind,'fields',p_fields);
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'settings_'||p_kind or previous.payload<>envelope then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 if p_kind='location_edit' then
  begin ref:=(p_fields->>'location_id')::uuid;resp:=nullif(p_fields->>'responsible_user_id','')::uuid;deputy:=nullif(p_fields->>'deputy_user_id','')::uuid;exception when others then raise exception 'invalid settings' using errcode='22023';end;
  select * into loc from public.inventory_locations where organization_id=p_org and id=ref for update;
  if not found then raise exception 'inventory setup denied' using errcode='42501';end if;
  nm:=btrim(coalesce(p_fields->>'name',loc.name));act:=coalesce((p_fields->>'active')::boolean,loc.active);
  if length(nm) not between 1 and 160 or (p_fields ? 'active' and jsonb_typeof(p_fields->'active')<>'boolean') then raise exception 'invalid settings' using errcode='22023';end if;
  if (resp is not null and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=resp and m.active))
   or (deputy is not null and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=deputy and m.active)) then raise exception 'inventory setup denied' using errcode='42501';end if;
  if resp is not null and resp=deputy then raise exception 'deputy must differ' using errcode='23514';end if;
  if p_fields->>'contact_email' is not null and p_fields->>'contact_email'<>'' and (length(p_fields->>'contact_email')>254 or p_fields->>'contact_email' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'invalid email' using errcode='22023';end if;
  if length(coalesce(p_fields->>'contact_phone',''))>40 then raise exception 'invalid phone' using errcode='22023';end if;
  if loc.active and not act and (exists(select 1 from public.inventory_stock_balances b where b.organization_id=p_org and b.location_id=ref and (b.physical>0 or b.reserved>0))
   or exists(select 1 from public.inventory_asset_custody c where c.organization_id=p_org and c.location_id=ref and c.status<>'retired')
   or exists(select 1 from public.inventory_locations ch where ch.organization_id=p_org and ch.parent_id=ref and ch.active)
   or exists(select 1 from public.inventory_transfers t where t.organization_id=p_org and t.remaining>0 and (t.source_id=ref or t.destination_id=ref))) then raise exception 'location in use' using errcode='23514';end if;
  update public.inventory_locations set name=nm,
   responsible_user_id=case when p_fields ? 'responsible_user_id' then resp else responsible_user_id end,
   deputy_user_id=case when p_fields ? 'deputy_user_id' then deputy else deputy_user_id end,
   contact_email=case when p_fields ? 'contact_email' then nullif(p_fields->>'contact_email','') else contact_email end,
   contact_phone=case when p_fields ? 'contact_phone' then nullif(p_fields->>'contact_phone','') else contact_phone end,
   active=act where organization_id=p_org and id=ref;
 else
  if exists(select 1 from jsonb_each(p_fields) e where jsonb_typeof(e.value)<>'number' or e.value::text !~ '^[0-9]+$') then raise exception 'invalid settings' using errcode='22023';end if;
  insert into public.inventory_settings(organization_id,scope,expiry_alert_days,warranty_alert_days,maintenance_lead_days)
  values(p_org,p_scope,coalesce((p_fields->>'expiry_alert_days')::int,30),coalesce((p_fields->>'warranty_alert_days')::int,30),coalesce((p_fields->>'maintenance_lead_days')::int,7))
  on conflict(organization_id,scope) do update set
   expiry_alert_days=coalesce((p_fields->>'expiry_alert_days')::int,inventory_settings.expiry_alert_days),
   warranty_alert_days=coalesce((p_fields->>'warranty_alert_days')::int,inventory_settings.warranty_alert_days),
   maintenance_lead_days=coalesce((p_fields->>'maintenance_lead_days')::int,inventory_settings.maintenance_lead_days),updated_at=now();
  ref:=p_request;
 end if;
 answer:=jsonb_build_object('ok',true,'event_id',ref);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'settings_'||p_kind,envelope,answer);
 return answer;
end $$;
create function codezero_private.inventory_settings_read(p_org uuid,p_scope text,p_kind text,p_location uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare answer jsonb;
begin
 if p_kind is null or p_kind not in ('grants','audit','parameters','policies','location') then raise exception 'invalid settings query' using errcode='22023';end if;
 if p_kind='parameters' then
  if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=auth.uid() and m.active) then raise exception 'inventory access denied' using errcode='42501';end if;
  select coalesce((select jsonb_build_object('expiry_alert_days',s.expiry_alert_days,'warranty_alert_days',s.warranty_alert_days,'maintenance_lead_days',s.maintenance_lead_days) from public.inventory_settings s where s.organization_id=p_org and s.scope=p_scope),
   jsonb_build_object('expiry_alert_days',30,'warranty_alert_days',30,'maintenance_lead_days',7)) into answer;
  return answer;
 end if;
 if not codezero_private.inventory_setup_allowed(p_org,p_scope) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if p_kind='grants' then
  select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',coalesce(nullif(m.display_name,''),'Colaborador'),'role',m.role,
   'has_seat',exists(select 1 from public.organization_module_seats s where s.organization_id=p_org and s.entitlement_key='inventory_'||p_scope and s.user_id=m.user_id),
   'can_view',coalesce(g.can_view,false),'can_operate',coalesce(g.can_operate,false),'can_approve',coalesce(g.can_approve,false),'can_view_cost',coalesce(g.can_view_cost,false),
   'implicit',m.role in ('owner','admin')) order by m.role in ('owner','admin') desc,m.display_name),'[]'::jsonb) into answer
  from public.organization_memberships m left join public.inventory_location_grants g on g.organization_id=m.organization_id and g.user_id=m.user_id and g.location_id=p_location and g.scope=p_scope
  where m.organization_id=p_org and m.active and (m.role in ('owner','admin') or g.user_id is not null)
   and exists(select 1 from public.inventory_locations l where l.organization_id=p_org and l.id=p_location);
 elsif p_kind='policies' then
  select coalesce(jsonb_agg(jsonb_build_object('product_id',p.id,'name',p.name,'sku',p.sku,'unit_scale',p.unit_scale,'minimum_units',r.minimum_units,'target_units',r.target_units,'safety_units',r.safety_units,'lead_days',r.lead_days) order by p.name),'[]'::jsonb) into answer
  from public.inventory_reorder_policies r join public.inventory_products p on p.organization_id=r.organization_id and p.id=r.product_id and p.scope=p_scope where r.organization_id=p_org and r.location_id=p_location;
 elsif p_kind='location' then
  select jsonb_build_object('id',l.id,'name',l.name,'code',l.code,'kind',l.kind,'active',l.active,'responsible_user_id',l.responsible_user_id,'deputy_user_id',l.deputy_user_id,'contact_email',l.contact_email,'contact_phone',l.contact_phone) into answer
  from public.inventory_locations l where l.organization_id=p_org and l.id=p_location;
  if answer is null then raise exception 'inventory setup denied' using errcode='42501';end if;
 else
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'entity',a.entity,'operation',a.operation,'target_id',a.target_id,'before',a.before,'after',a.after,'created_at',a.created_at,
   'actor_name',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=a.actor_id)) order by a.created_at desc),'[]'::jsonb) into answer
  from (select * from public.inventory_settings_audit x where x.organization_id=p_org and (x.scope is null or x.scope=p_scope or x.entity='location') order by x.created_at desc limit 100) a;
 end if;
 return answer;
end $$;
create function public.inventory_settings_update(p_org uuid,p_request uuid,p_scope text,p_kind text,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_settings_update(p_org,p_request,p_scope,p_kind,p_fields); $$;
create function public.inventory_settings_read(p_org uuid,p_scope text,p_kind text,p_location uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_settings_read(p_org,p_scope,p_kind,p_location); $$;
revoke all on function codezero_private.inventory_settings_update(uuid,uuid,text,text,jsonb),codezero_private.inventory_settings_read(uuid,text,text,uuid),public.inventory_settings_update(uuid,uuid,text,text,jsonb),public.inventory_settings_read(uuid,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_settings_update(uuid,uuid,text,text,jsonb),codezero_private.inventory_settings_read(uuid,text,text,uuid),public.inventory_settings_update(uuid,uuid,text,text,jsonb),public.inventory_settings_read(uuid,text,text,uuid) to authenticated;
commit;
