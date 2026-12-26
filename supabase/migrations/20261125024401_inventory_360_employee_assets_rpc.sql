begin;
-- Employee incident reports (damage, loss, malfunction) and the per-person equipment dossier used by onboarding
-- and offboarding. Employees can only report on assets in their own custody; they never change custody.
create table public.inventory_asset_incidents (
 organization_id uuid not null, id uuid not null default gen_random_uuid(), asset_id uuid not null, location_id uuid not null,
 reporter_id uuid not null, kind text not null check(kind in ('damage','loss','malfunction','other')),
 description text not null check(length(btrim(description)) between 1 and 1000),
 status text not null default 'open' check(status in ('open','resolved')),
 resolution text check(resolution is null or length(btrim(resolution)) between 1 and 1000),
 resolved_by uuid, resolved_at timestamptz, created_at timestamptz not null default now(),
 primary key(organization_id,id), foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 check((status='resolved')=(resolved_by is not null and resolved_at is not null and resolution is not null))
);
create index inventory_asset_incidents_open_idx on public.inventory_asset_incidents(organization_id,location_id,status,created_at desc);
create index inventory_asset_incidents_asset_idx on public.inventory_asset_incidents(organization_id,asset_id);
alter table public.inventory_asset_incidents enable row level security;
revoke all on public.inventory_asset_incidents from public,anon,authenticated;
create function codezero_private.inventory_incident_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'incident history is immutable' using errcode='23514';end if;
 if (new.organization_id,new.id,new.asset_id,new.location_id,new.reporter_id,new.kind,new.description,new.created_at) is distinct from (old.organization_id,old.id,old.asset_id,old.location_id,old.reporter_id,old.kind,old.description,old.created_at)
  or old.status<>'open' or new.status<>'resolved' then raise exception 'incident history is immutable' using errcode='23514';end if;
 return new;
end $$;
create trigger inventory_asset_incidents_guard before update or delete on public.inventory_asset_incidents for each row execute function codezero_private.inventory_incident_guard();
create function codezero_private.inventory_assets_eligible(p_org uuid,p_user uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organizations o join public.organization_memberships m on m.organization_id=o.id and m.user_id=p_user and m.active
 where o.id=p_org and o.active and (
 exists(select 1 from public.platform_internal_organizations i where i.organization_id=o.id and i.platform_owner_id=p_user and i.enabled and m.role='owner')
 or (exists(select 1 from public.organization_module_entitlements e where e.organization_id=o.id and e.entitlement_key='inventory_assets' and e.active and e.valid_until>now() and e.seat_limit>0)
 and exists(select 1 from public.organization_module_seats s where s.organization_id=o.id and s.entitlement_key='inventory_assets' and s.user_id=p_user))));
$$;
create function codezero_private.inventory_incident_report(p_org uuid,p_request uuid,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); asset uuid; c public.inventory_asset_custody%rowtype; why text; typ text; previous public.inventory_command_receipts%rowtype; item uuid:=gen_random_uuid(); answer jsonb;
begin
 if actor is null or p_org is null or p_request is null or jsonb_typeof(p_fields) is distinct from 'object'
  or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('asset_id','kind','description')) then raise exception 'invalid incident' using errcode='22023';end if;
 begin asset:=(p_fields->>'asset_id')::uuid;exception when others then raise exception 'invalid incident' using errcode='22023';end;
 typ:=p_fields->>'kind';why:=btrim(coalesce(p_fields->>'description',''));
 if asset is null or typ is null or typ not in ('damage','loss','malfunction','other') or length(why) not between 1 and 1000 then raise exception 'invalid incident' using errcode='22023';end if;
 if not codezero_private.inventory_assets_eligible(p_org,actor) then raise exception 'inventory access denied' using errcode='42501';end if;
 select * into c from public.inventory_asset_custody where organization_id=p_org and asset_id=asset;
 if not found or c.custodian_id is distinct from actor or c.status not in ('assigned','loaned') then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'incident' or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 insert into public.inventory_asset_incidents(organization_id,id,asset_id,location_id,reporter_id,kind,description) values(p_org,item,asset,c.location_id,actor,typ,why);
 answer:=jsonb_build_object('ok',true,'event_id',item);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'incident',p_fields,answer);
 return answer;
end $$;
create function codezero_private.inventory_incident_resolve(p_org uuid,p_request uuid,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); inc public.inventory_asset_incidents%rowtype; why text; previous public.inventory_command_receipts%rowtype; answer jsonb; ref uuid;
begin
 if actor is null or p_request is null or jsonb_typeof(p_fields) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('incident_id','resolution')) then raise exception 'invalid incident' using errcode='22023';end if;
 begin ref:=(p_fields->>'incident_id')::uuid;exception when others then raise exception 'invalid incident' using errcode='22023';end;
 why:=btrim(coalesce(p_fields->>'resolution',''));if ref is null or length(why) not between 1 and 1000 then raise exception 'invalid incident' using errcode='22023';end if;
 select * into inc from public.inventory_asset_incidents where organization_id=p_org and id=ref for update;
 if not found or not codezero_private.inventory_can(p_org,inc.location_id,'assets','operate') or inc.reporter_id=actor then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'incident_resolve' or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 if inc.status<>'open' then raise exception 'incident closed' using errcode='23514';end if;
 update public.inventory_asset_incidents set status='resolved',resolution=why,resolved_by=actor,resolved_at=now() where organization_id=p_org and id=ref;
 answer:=jsonb_build_object('ok',true,'event_id',ref);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'incident_resolve',p_fields,answer);
 return answer;
end $$;
-- Location viewers see incidents of their location; an employee sees the ones they reported.
create function codezero_private.inventory_incident_read(p_org uuid,p_location uuid,p_mine boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb;
begin
 if actor is null then raise exception 'inventory access denied' using errcode='42501';end if;
 if coalesce(p_mine,false) then if not codezero_private.inventory_assets_eligible(p_org,actor) then raise exception 'inventory access denied' using errcode='42501';end if;
 elsif p_location is null or not codezero_private.inventory_can(p_org,p_location,'assets','view') then raise exception 'inventory access denied' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'asset_id',i.asset_id,'asset_name',a.name,'asset_tag',a.tag,'kind',i.kind,'description',i.description,'status',i.status,'resolution',i.resolution,'created_at',i.created_at,'resolved_at',i.resolved_at,
  'reporter_name',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=i.reporter_id),
  'can_resolve',i.status='open' and i.reporter_id<>actor and codezero_private.inventory_can(p_org,i.location_id,'assets','operate')) order by i.status,i.created_at desc),'[]'::jsonb) into answer
 from (select * from public.inventory_asset_incidents x where x.organization_id=p_org and (case when coalesce(p_mine,false) then x.reporter_id=actor else x.location_id=p_location end) order by x.created_at desc limit 100) i
 join public.inventory_assets a on a.organization_id=i.organization_id and a.id=i.asset_id;
 return answer;
end $$;
-- Equipment dossier of one person (onboarding/offboarding): assets in custody with accessories, documents and open incidents.
-- Only owner/admin (same rule as the existing offboarding asset read). Never returns costs. Never blocks employment actions.
create function codezero_private.inventory_employee_equipment(p_org uuid,p_employee uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=actor and m.active and m.role in ('owner','admin'))
  or p_employee is null or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_employee)
  or not codezero_private.inventory_assets_eligible(p_org,actor) then raise exception 'inventory access denied' using errcode='42501';end if;
 return jsonb_build_object(
  'assets',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'tag',a.tag,'name',a.name,'serial',a.serial,'status',c.status,'condition',c.condition,'due_at',c.due_at,'location_id',c.location_id,'parent_id',l.parent_id) order by l.parent_id nulls first,a.tag),'[]'::jsonb)
    from public.inventory_asset_custody c join public.inventory_assets a on a.organization_id=c.organization_id and a.id=c.asset_id
    left join public.inventory_accessory_links l on l.organization_id=c.organization_id and l.child_id=c.asset_id
    where c.organization_id=p_org and c.custodian_id=p_employee and c.status in ('assigned','loaned') and codezero_private.inventory_can(p_org,c.location_id,'assets','view')),
  'documents',(select coalesce(jsonb_agg(jsonb_build_object('asset_id',d.asset_id,'asset_tag',a.tag,'kind',d.kind,'created_at',d.created_at,'signature_status',r.status,'signature_kind',r.kind) order by d.created_at desc),'[]'::jsonb)
    from public.inventory_asset_documents d join public.emp_doc_signature_requests r on r.organization_id=d.organization_id and r.id=d.signature_request_id
    join public.inventory_assets a on a.organization_id=d.organization_id and a.id=d.asset_id
    join public.inventory_asset_custody c on c.organization_id=d.organization_id and c.asset_id=d.asset_id
    where d.organization_id=p_org and d.signer_id=p_employee and codezero_private.inventory_can(p_org,c.location_id,'assets','view')),
  'incidents',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'asset_tag',a.tag,'kind',i.kind,'description',i.description,'created_at',i.created_at) order by i.created_at desc),'[]'::jsonb)
    from public.inventory_asset_incidents i join public.inventory_assets a on a.organization_id=i.organization_id and a.id=i.asset_id
    where i.organization_id=p_org and i.reporter_id=p_employee and i.status='open' and codezero_private.inventory_can(p_org,i.location_id,'assets','view')));
end $$;
create function public.inventory_incident_report(p_org uuid,p_request uuid,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_incident_report(p_org,p_request,p_fields); $$;
create function public.inventory_incident_resolve(p_org uuid,p_request uuid,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_incident_resolve(p_org,p_request,p_fields); $$;
create function public.inventory_incident_read(p_org uuid,p_location uuid default null,p_mine boolean default false) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_incident_read(p_org,p_location,p_mine); $$;
create function public.inventory_employee_equipment(p_org uuid,p_employee uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_employee_equipment(p_org,p_employee); $$;
revoke all on function codezero_private.inventory_assets_eligible(uuid,uuid),codezero_private.inventory_incident_guard() from public,anon,authenticated,service_role;
revoke all on function codezero_private.inventory_incident_report(uuid,uuid,jsonb),codezero_private.inventory_incident_resolve(uuid,uuid,jsonb),codezero_private.inventory_incident_read(uuid,uuid,boolean),codezero_private.inventory_employee_equipment(uuid,uuid),public.inventory_incident_report(uuid,uuid,jsonb),public.inventory_incident_resolve(uuid,uuid,jsonb),public.inventory_incident_read(uuid,uuid,boolean),public.inventory_employee_equipment(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_incident_report(uuid,uuid,jsonb),codezero_private.inventory_incident_resolve(uuid,uuid,jsonb),codezero_private.inventory_incident_read(uuid,uuid,boolean),codezero_private.inventory_employee_equipment(uuid,uuid),public.inventory_incident_report(uuid,uuid,jsonb),public.inventory_incident_resolve(uuid,uuid,jsonb),public.inventory_incident_read(uuid,uuid,boolean),public.inventory_employee_equipment(uuid,uuid) to authenticated;
commit;
