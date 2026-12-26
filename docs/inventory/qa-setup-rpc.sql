begin;
-- First-location bootstrap must not depend on already having an inventory location.
create function codezero_private.inventory_setup_allowed(p_org uuid,p_scope text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(p_scope in ('assets','operations') and exists(
 select 1 from public.organizations o join public.organization_memberships m on m.organization_id=o.id and m.user_id=auth.uid() and m.active and m.role in ('owner','admin')
 where o.id=p_org and o.active and (
 exists(select 1 from public.platform_internal_organizations i where i.organization_id=o.id and i.platform_owner_id=m.user_id and i.enabled and m.role='owner')
 or (exists(select 1 from public.organization_module_entitlements e where e.organization_id=o.id and e.entitlement_key='inventory_'||p_scope and e.active and e.valid_until>now() and e.seat_limit>0)
 and exists(select 1 from public.organization_module_seats s where s.organization_id=o.id and s.entitlement_key='inventory_'||p_scope and s.user_id=m.user_id))
 )),false);
$$;
revoke all on function codezero_private.inventory_setup_allowed(uuid,text) from public,anon,authenticated,service_role;

create function codezero_private.inventory_setup(p_org uuid,p_request uuid,p_scope text,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); allowed text[]; old public.inventory_command_receipts%rowtype; envelope jsonb; answer jsonb; item uuid:=gen_random_uuid(); branch uuid; parent uuid; loc uuid; member uuid; product uuid; nm text; cd text; typ text; resp uuid; deputy uuid; k text; v boolean; op boolean; ap boolean; costs boolean; mn bigint; tgt bigint; safety bigint; lead integer; inserted integer;
begin
 if actor is null or p_org is null or p_request is null or not codezero_private.inventory_setup_allowed(p_org,p_scope) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'invalid fields' using errcode='22023';end if;
 case p_kind
 when 'location' then allowed:=array['branch_id','parent_id','code','name','kind','responsible_user_id','deputy_user_id','contact_email','contact_phone'];
 when 'category' then allowed:=array['name'];
 when 'default_categories' then allowed:=array[]::text[];
 when 'grant' then allowed:=array['location_id','user_id','can_view','can_operate','can_approve','can_view_cost'];
 when 'reorder' then allowed:=array['location_id','product_id','minimum_units','target_units','safety_units','lead_days'];
 else raise exception 'unsupported setup command' using errcode='22023';end case;
 if exists(select 1 from jsonb_object_keys(p_fields) x where not(x=any(allowed))) then raise exception 'unexpected field' using errcode='22023';end if;
 envelope:=jsonb_build_object('scope',p_scope,'fields',p_fields);
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
 if old.command_kind<>'setup_'||p_kind or old.payload<>envelope then raise exception 'inventory request conflict' using errcode='22023';end if;
 return old.result;end if;
 case p_kind
 when 'location' then
 branch:=(p_fields->>'branch_id')::uuid;parent:=nullif(p_fields->>'parent_id','')::uuid;resp:=nullif(p_fields->>'responsible_user_id','')::uuid;deputy:=nullif(p_fields->>'deputy_user_id','')::uuid;
 nm:=btrim(p_fields->>'name');cd:=upper(btrim(p_fields->>'code'));typ:=p_fields->>'kind';
 if coalesce(length(nm),0) not between 1 and 160 or coalesce(length(cd),0) not between 1 and 60 or typ is null or typ not in ('warehouse','office','store_floor','zone','shelf') then raise exception 'invalid location' using errcode='22023';end if;
 if not exists(select 1 from public.tt_branches b where b.organization_id=p_org and b.id=branch and b.active) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if (typ in ('zone','shelf') and parent is null) or (parent is not null and not exists(select 1 from public.inventory_locations l where l.organization_id=p_org and l.branch_id=branch and l.id=parent and l.active and ((typ='zone' and l.kind in ('warehouse','office','store_floor')) or (typ='shelf' and l.kind in ('warehouse','office','store_floor','zone'))))) then raise exception 'invalid location hierarchy' using errcode='23514';end if;
 if resp is not null and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=resp and m.active) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if deputy is not null and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=deputy and m.active) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if p_fields->>'contact_email' is not null and (length(p_fields->>'contact_email')>254 or p_fields->>'contact_email' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'invalid email' using errcode='22023';end if;
 if length(coalesce(p_fields->>'contact_phone',''))>40 then raise exception 'invalid phone' using errcode='22023';end if;
 insert into public.inventory_locations(organization_id,id,branch_id,parent_id,code,name,kind,responsible_user_id,deputy_user_id,contact_email,contact_phone) values(p_org,item,branch,parent,cd,nm,typ,resp,deputy,p_fields->>'contact_email',p_fields->>'contact_phone');
 when 'category' then
 nm:=btrim(p_fields->>'name');if coalesce(length(nm),0) not between 1 and 120 then raise exception 'invalid category' using errcode='22023';end if;
 insert into public.inventory_categories(organization_id,id,scope,name) values(p_org,item,p_scope,nm);
 when 'default_categories' then
 insert into public.inventory_categories(organization_id,scope,name)
 select p_org,p_scope,x from unnest(case when p_scope='assets' then array['Tecnología','Accesorios','Mobiliario','Herramientas','Consumibles de oficina'] else array['Mercancía','Materia prima','Empaque','Consumibles operativos','Refacciones'] end) x
 on conflict(organization_id,scope,name) do nothing;
 get diagnostics inserted=row_count;
 when 'grant' then
 loc:=(p_fields->>'location_id')::uuid;member:=(p_fields->>'user_id')::uuid;
 if not codezero_private.inventory_can(p_org,loc,p_scope,'view') or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=member and m.active and m.role not in ('owner','admin')) then raise exception 'inventory setup denied' using errcode='42501';end if;
 foreach k in array array['can_view','can_operate','can_approve','can_view_cost'] loop
 if jsonb_typeof(p_fields->k) is distinct from 'boolean' then raise exception 'invalid permission' using errcode='22023';end if;end loop;
 v:=(p_fields->>'can_view')::boolean;op:=(p_fields->>'can_operate')::boolean;ap:=(p_fields->>'can_approve')::boolean;costs:=(p_fields->>'can_view_cost')::boolean;
 if not v and (op or ap or costs) then raise exception 'view permission required' using errcode='23514';end if;
 if v and not exists(select 1 from public.organization_module_seats s where s.organization_id=p_org and s.entitlement_key='inventory_'||p_scope and s.user_id=member) then raise exception 'inventory setup denied' using errcode='42501';end if;
 insert into public.inventory_location_grants(organization_id,user_id,location_id,scope,can_view,can_operate,can_approve,can_view_cost) values(p_org,member,loc,p_scope,v,op,ap,costs)
 on conflict(organization_id,user_id,location_id,scope) do update set can_view=excluded.can_view,can_operate=excluded.can_operate,can_approve=excluded.can_approve,can_view_cost=excluded.can_view_cost;
 item:=loc;
 when 'reorder' then
 loc:=(p_fields->>'location_id')::uuid;product:=(p_fields->>'product_id')::uuid;
 if not codezero_private.inventory_can(p_org,loc,p_scope,'operate') or not exists(select 1 from public.inventory_products p where p.organization_id=p_org and p.id=product and p.scope=p_scope and p.active) then raise exception 'inventory setup denied' using errcode='42501';end if;
 foreach k in array array['minimum_units','target_units','safety_units','lead_days'] loop
 if jsonb_typeof(p_fields->k) is distinct from 'number' or coalesce(p_fields->>k,'') !~ '^[0-9]+$' or (p_fields->>k)::numeric>9007199254740991 then raise exception 'invalid reorder value' using errcode='22023';end if;end loop;
 mn:=(p_fields->>'minimum_units')::bigint;tgt:=(p_fields->>'target_units')::bigint;safety:=(p_fields->>'safety_units')::bigint;lead:=(p_fields->>'lead_days')::integer;
 if tgt<mn or safety>tgt or lead>3650 then raise exception 'invalid reorder policy' using errcode='23514';end if;
 insert into public.inventory_reorder_policies(organization_id,product_id,location_id,minimum_units,target_units,safety_units,lead_days) values(p_org,product,loc,mn,tgt,safety,lead)
 on conflict(organization_id,product_id,location_id) do update set minimum_units=excluded.minimum_units,target_units=excluded.target_units,safety_units=excluded.safety_units,lead_days=excluded.lead_days;
 item:=product;
 end case;
 answer:=jsonb_build_object('ok',true,'event_id',item,'inserted_categories',inserted);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'setup_'||p_kind,envelope,answer);
 return answer;
end $$;
create function public.inventory_setup(p_org uuid,p_request uuid,p_scope text,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select codezero_private.inventory_setup(p_org,p_request,p_scope,p_kind,p_fields);
$$;
revoke all on function codezero_private.inventory_setup(uuid,uuid,text,text,jsonb),public.inventory_setup(uuid,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_setup(uuid,uuid,text,text,jsonb),public.inventory_setup(uuid,uuid,text,text,jsonb) to authenticated;
commit;