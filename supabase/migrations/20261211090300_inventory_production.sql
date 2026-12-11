begin;
create table codezero_private.inventory_recipes(
 org uuid not null,loc uuid not null,scope text not null, id uuid primary key,product uuid not null,
 version integer not null,kind text not null check(kind in ('kit','recipe')),output_qty bigint not null check(output_qty>0),
 components jsonb not null,currency text not null check(currency ~ '^[A-Z]{3}$'),actor uuid not null,
 created timestamptz not null default clock_timestamp(),unique(org,loc,scope,product,version),
 foreign key(org,product) references public.inventory_products(organization_id,id),
 foreign key(org,loc) references public.inventory_locations(organization_id,id)
);
create table codezero_private.inventory_runs(
 id uuid primary key,recipe uuid not null references codezero_private.inventory_recipes,actor uuid not null,
 operation text not null check(operation in ('assemble','disassemble')),batches integer not null check(batches between 1 and 100000),
 cost_minor numeric not null,created timestamptz not null default clock_timestamp()
);
create index on codezero_private.inventory_runs(recipe,created desc);
revoke all on codezero_private.inventory_recipes,codezero_private.inventory_runs from public,anon,authenticated,service_role;
create function codezero_private.inventory_production(p_org uuid,p_location uuid,p_scope text,p_action text,p_request uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=auth.uid(); financial boolean:=codezero_private.inventory_can(p_org,p_location,p_scope,'view_cost');
 rec codezero_private.inventory_recipes%rowtype; component record; cost numeric:=0; units integer; stock bigint;
 answer jsonb; line jsonb; version_no integer; output_id uuid; parts jsonb; current_product uuid;
begin
 if actor_id is null or codezero_private.inventory_can(p_org,p_location,p_scope,'view') is not true then raise insufficient_privilege;end if;
 if p_action='list' then
 select coalesce(jsonb_agg(q order by q.created desc),'[]') into answer from (
 select r.id,r.kind,r.version,r.output_qty,r.created,p.name,p.sku,p.unit_scale,
 case when financial then r.currency end currency,
 (select min(floor(coalesce(b.available,0)::numeric/(x.qty+x.waste))) from jsonb_to_recordset(r.components) x(product uuid,qty bigint,waste bigint)
 left join public.inventory_stock_balances b on b.organization_id=p_org and b.product_id=x.product and b.location_id=p_location and b.lot_id is null) capacity,
 (select jsonb_agg(jsonb_build_object('name',c.name,'sku',c.sku,'product',c.id,'qty',x.qty,'waste',x.waste,'scale',c.unit_scale,
 'short',coalesce(b.available,0)<x.qty+x.waste,'cost',case when financial then x.cost end))
 from jsonb_to_recordset(r.components) x(product uuid,qty bigint,waste bigint,cost bigint)
 join public.inventory_products c on c.organization_id=p_org and c.id=x.product
 left join public.inventory_stock_balances b on b.organization_id=p_org and b.product_id=c.id and b.location_id=p_location and b.lot_id is null) components,
 (select jsonb_agg(h order by h.created desc) from (select u.created,u.actor,u.operation,u.batches,case when financial then u.cost_minor end cost
 from codezero_private.inventory_runs u where u.recipe=r.id order by u.created desc limit 50) h) history
 from codezero_private.inventory_recipes r join public.inventory_products p on p.organization_id=r.org and p.id=r.product
 where r.org=p_org and r.loc=p_location and r.scope=p_scope) q;
 return answer;
 end if;
 if p_request is null or codezero_private.inventory_can(p_org,p_location,p_scope,'operate') is not true then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||p_location::text||'production',0));
 if p_action='save' then
 if financial is not true or codezero_private.inventory_setup_allowed(p_org,p_scope) is not true then raise insufficient_privilege;end if;
 output_id:=(p_data->>'product')::uuid;parts:=p_data->'components';
 if coalesce(jsonb_array_length(parts),0) not between 1 and 100 or
 (select count(distinct x.product) from jsonb_to_recordset(parts) x(product uuid))<>jsonb_array_length(parts) then raise invalid_parameter_value;end if;
 perform 1 from public.inventory_products where organization_id=p_org and scope=p_scope and id=output_id and active and not tracks_lots for share;
 if not found then raise check_violation;end if;
 for component in select * from jsonb_to_recordset(parts) x(product uuid,qty bigint,waste bigint,cost bigint) loop
 if component.product=output_id or coalesce(component.qty,0)<=0 or coalesce(component.waste,-1)<0 or coalesce(component.cost,-1)<0
 or component.qty+component.waste>9007199254740991 then raise invalid_parameter_value;end if;
 perform 1 from public.inventory_products where organization_id=p_org and scope=p_scope and id=component.product and active and not tracks_lots for share;
 if not found then raise check_violation;end if;
 end loop;
 select coalesce(max(version),0)+1 into version_no from codezero_private.inventory_recipes where org=p_org and loc=p_location and scope=p_scope and product=output_id;
 insert into codezero_private.inventory_recipes(org,loc,scope,id,product,version,kind,output_qty,components,currency,actor)
 values(p_org,p_location,p_scope,p_request,output_id,version_no,p_data->>'kind',(p_data->>'output')::bigint,parts,p_data->>'currency',actor_id);
 return jsonb_build_object('version',version_no);
 end if;
 if coalesce(p_action,'') not in ('assemble','disassemble') then raise invalid_parameter_value;end if;
 select * into strict rec from codezero_private.inventory_recipes where org=p_org and loc=p_location and scope=p_scope and id=(p_data->>'recipe')::uuid;
 units:=(p_data->>'batches')::integer;
 if units is null or units not between 1 and 100000 then raise invalid_parameter_value;end if;
 if exists(select from codezero_private.inventory_runs where id=p_request and recipe=rec.id and operation=p_action and actor=actor_id and batches=units) then return '{"ok":true}';end if;
 if p_action='disassemble' then
 perform codezero_private.inventory_execute_command(p_org,gen_random_uuid(),'stock',jsonb_build_object('location_id',p_location,'product_id',rec.product,'kind','consume','quantity',rec.output_qty*units,'reason',p_action||' '||p_request));
 end if;
 for component in select x.*,p.unit_scale from jsonb_to_recordset(rec.components) x(product uuid,qty bigint,waste bigint,cost bigint)
 join public.inventory_products p on p.organization_id=p_org and p.id=x.product order by x.product loop
 line:=jsonb_build_object('location_id',p_location,'product_id',component.product,'reason',p_action||' '||p_request);
 perform codezero_private.inventory_execute_command(p_org,gen_random_uuid(),'stock',line||jsonb_build_object('kind',case when p_action='assemble' then 'consume' else 'receive' end,'quantity',component.qty*units));
 if p_action='assemble' and component.waste>0 then
 perform codezero_private.inventory_execute_command(p_org,gen_random_uuid(),'stock',line||jsonb_build_object('kind','waste','quantity',component.waste*units));
 end if;
 cost:=cost+component.cost::numeric*(component.qty+case when p_action='assemble' then component.waste else 0 end)*units/power(10::numeric,component.unit_scale);
 end loop;
 if p_action='assemble' then
 perform codezero_private.inventory_execute_command(p_org,gen_random_uuid(),'stock',jsonb_build_object('location_id',p_location,'product_id',rec.product,'kind','receive','quantity',rec.output_qty*units,'reason',p_action||' '||p_request));
 end if;
 insert into codezero_private.inventory_runs(id,recipe,actor,operation,batches,cost_minor) values(p_request,rec.id,actor_id,p_action,units,round(cost));
 return '{"ok":true}';
end $$;
create function public.inventory_production(p_org uuid,p_location uuid,p_scope text,p_action text,p_request uuid,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select codezero_private.inventory_production($1,$2,$3,$4,$5,$6) $$;
revoke all on function public.inventory_production(uuid,uuid,text,text,uuid,jsonb),codezero_private.inventory_production(uuid,uuid,text,text,uuid,jsonb) from public,anon,service_role;
grant execute on function public.inventory_production(uuid,uuid,text,text,uuid,jsonb),codezero_private.inventory_production(uuid,uuid,text,text,uuid,jsonb) to authenticated;
commit;
