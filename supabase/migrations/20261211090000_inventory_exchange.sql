begin;
create table codezero_private.inventory_exchange_log(
 id uuid primary key default gen_random_uuid(), org uuid not null, loc uuid not null, scope text not null,
 actor uuid not null default auth.uid(), happened timestamptz not null default clock_timestamp(),
 action text not null, kind text not null, details jsonb not null, reverses uuid unique references codezero_private.inventory_exchange_log
);
create index on codezero_private.inventory_exchange_log(org,loc,scope,happened desc);
revoke all on codezero_private.inventory_exchange_log from public,anon,authenticated,service_role;
create function codezero_private.inventory_exchange(p_org uuid,p_location uuid,p_scope text,p_action text,p_kind text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r jsonb; fields jsonb; result jsonb; items jsonb:='[]'; idx int:=0; target uuid;
 batch codezero_private.inventory_exchange_log%rowtype; branch uuid; search_term text:=lower(btrim(p_data->>'search'));
begin
 if auth.uid() is null or codezero_private.inventory_can(p_org,p_location,p_scope,'view') is not true then raise insufficient_privilege; end if;
 if p_action='history' then
 return (select coalesce(jsonb_agg(q),'[]') from (select id,actor,happened,action,kind,reverses,
 case when action='export' then details else jsonb_build_object('rows',jsonb_array_length(details),'accepted',(select count(*) from jsonb_array_elements(details) v where v ? 'id')) end summary
 from codezero_private.inventory_exchange_log where org=p_org and loc=p_location and scope=p_scope
 and (kind not in ('valuation','value_history','obsolete','stock_value','purchases') or codezero_private.inventory_can(p_org,p_location,p_scope,'view_cost'))
 and (actor=auth.uid() or codezero_private.inventory_can(p_org,p_location,p_scope,'approve'))
 order by happened desc limit 100) q);
 end if;
 if p_action='export' or (p_action='chart' and p_kind='valuation') then
 if (p_action='export' and coalesce(p_data->>'format','') not in ('csv','xlsx','pdf')) or length(search_term)>100 then raise invalid_parameter_value;end if;
 if p_kind in ('stock_value','purchases') and codezero_private.inventory_can(p_org,p_location,p_scope,'view_cost') is not true then raise insufficient_privilege;end if;
 if p_kind in ('assets','stock') then
 loop
 r:=codezero_private.inventory_register_read(p_org,p_location,p_scope,p_kind,target,100,'');
 items:=items||r;
 exit when jsonb_array_length(r)<100;
 target:=(r->99->>'id')::uuid;
 end loop;
 if p_kind='assets' and codezero_private.inventory_can(p_org,p_location,p_scope,'approve') then
 select coalesce(jsonb_agg(v||jsonb_build_object('employee',e.id,'department',d.name)),'[]') into items
 from jsonb_array_elements(items) v join public.inventory_asset_custody c on c.organization_id=p_org and c.asset_id=(v->>'id')::uuid and c.location_id=p_location
 left join public.tt_employees e on e.organization_id=p_org and e.user_id=c.custodian_id and e.active
 left join public.tt_departments d on d.organization_id=p_org and d.id=e.department_id;
 end if;
 elsif p_kind in ('valuation','value_history','obsolete') and p_scope='assets' then
 if codezero_private.inventory_can(p_org,p_location,p_scope,'view_cost') is not true then raise insufficient_privilege;end if;
 select coalesce(jsonb_agg(q),'[]') into items from (
 select a.tag,a.name,v.created,v.actor,v.original,v.residual,v.currency,v.months,v.start_date,v.method,
 case when v.method='none' then v.original else v.original-round((v.original-v.residual)::numeric*least(v.months,elapsed.n)/v.months) end current_minor,
 elapsed.n>=v.months as life_expired
 from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 join lateral (select * from codezero_private.inventory_asset_values x where x.org=p_org and x.asset=a.id order by x.created desc limit case when p_kind='value_history' then null else 1 end) v on true
 cross join lateral (select extract(year from age(current_date,v.start_date))*12+extract(month from age(current_date,v.start_date)) n) elapsed
 where a.organization_id=p_org and c.location_id=p_location and (p_kind<>'obsolete' or elapsed.n>=v.months)) q;
 if p_action='chart' then return items;end if;
 elsif p_kind='obsolescence' and p_scope='assets' then
 if codezero_private.inventory_can(p_org,p_location,p_scope,'approve') is not true then raise insufficient_privilege;end if;
 select jsonb_agg(q) into items from (
 select a.tag,a.name,h.created,h.actor,h.obsolete,h.reason from codezero_private.inventory_condition_reviews h
 join public.inventory_assets a on a.organization_id=h.org and a.id=h.asset
 where h.org=p_org and h.loc=p_location order by h.created desc) q;
 elsif p_kind='incidents' and p_scope='assets' then
 if codezero_private.inventory_can(p_org,p_location,p_scope,'approve') is not true then raise insufficient_privilege;end if;
 select jsonb_agg(q) into items from (select a.tag,a.name,i.kind,i.created_at,i.status from public.inventory_asset_incidents i
 join public.inventory_assets a on a.organization_id=i.organization_id and a.id=i.asset_id
 where i.organization_id=p_org and i.location_id=p_location and i.kind in ('damage','loss')) q;
 elsif p_kind='movements' then
 select jsonb_agg(q) into items from (select e.id,e.recorded_at,e.kind,p.sku,p.name,e.quantity,p.unit_scale,e.actor_id
 from public.inventory_stock_events e join public.inventory_products p on p.organization_id=e.organization_id and p.id=e.product_id
 where e.organization_id=p_org and e.location_id=p_location and p.scope=p_scope order by e.recorded_at desc) q;
 elsif p_kind='transfers' then
 select jsonb_agg(q) into items from (select t.id,p.sku,t.source_id,t.destination_id,t.initial_quantity,t.remaining,p.unit_scale
 from public.inventory_transfers t join public.inventory_products p on p.organization_id=t.organization_id and p.id=t.product_id
 where t.organization_id=p_org and p_location in (t.source_id,t.destination_id) and p.scope=p_scope
 and codezero_private.inventory_can(p_org,t.source_id,p_scope,'view') and codezero_private.inventory_can(p_org,t.destination_id,p_scope,'view')) q;
 elsif p_kind='stock_value' then
 -- Last recorded purchase cost at this location. Never convert or mix currencies.
 select jsonb_agg(q) into items from (
 select p.sku,p.name,p.unit,stock.physical/power(10::numeric,p.unit_scale) quantity,
 last_cost.received_at,last_cost.currency,last_cost.unit_cost_minor,
 round(stock.physical*last_cost.unit_cost_minor/power(10::numeric,p.unit_scale)) estimated_value_minor
 from (select product_id,sum(physical) physical from public.inventory_stock_balances where organization_id=p_org and location_id=p_location group by product_id) stock
 join public.inventory_products p on p.organization_id=p_org and p.scope=p_scope and p.id=stock.product_id
 left join lateral (select o.currency,l.unit_cost_minor,h.received_at from public.inventory_purchase_receipts h
 join public.inventory_purchase_lines l on l.organization_id=h.organization_id and l.order_id=h.order_id and l.id=h.line_id
 join public.inventory_purchase_orders o on o.organization_id=h.organization_id and o.id=h.order_id
 where h.organization_id=p_org and h.location_id=p_location and h.product_id=p.id and l.unit_cost_minor is not null
 order by h.received_at desc,h.id desc limit 1) last_cost on true) q;
 elsif p_kind='purchases' then
 select jsonb_agg(q) into items from (select o.id,o.created_at,o.status,p.sku,l.ordered,l.received,l.unit_cost_minor,o.currency,
 l.received::numeric*l.unit_cost_minor/power(10::numeric,p.unit_scale) received_value_minor
 from public.inventory_purchase_orders o join public.inventory_purchase_lines l on l.organization_id=o.organization_id and l.order_id=o.id
 join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id
 where o.organization_id=p_org and o.location_id=p_location and p.scope=p_scope) q;
 else raise invalid_parameter_value;end if;
 select coalesce(jsonb_agg(v),'[]') into items from jsonb_array_elements(items) v where exists
 (select 1 from jsonb_each_text(v) f where (coalesce(p_data->>'field','')='' or f.key=p_data->>'field') and strpos(lower(f.value),coalesce(search_term,''))>0);
 if nullif(p_data->>'field','') is not null then
 if p_data->>'field' not in ('department','employee','custodian_name','sku','status','kind','actor_id') then raise invalid_parameter_value;end if;
 end if;
 insert into codezero_private.inventory_exchange_log(org,loc,scope,action,kind,details)
 values(p_org,p_location,p_scope,p_action,p_kind,jsonb_build_object('search',search_term,'field',p_data->>'field','format',p_data->>'format','rows',jsonb_array_length(items)));
 return items;
 end if;
 if codezero_private.inventory_can(p_org,p_location,p_scope,'operate') is not true then raise insufficient_privilege;end if;
 if p_action='reverse' then
 select * into strict batch from codezero_private.inventory_exchange_log where org=p_org and loc=p_location and scope=p_scope and action='import' and id=(p_data->>'id')::uuid for update;
 if codezero_private.inventory_can(p_org,p_location,p_scope,'approve') is not true or codezero_private.inventory_setup_allowed(p_org,p_scope) is not true then raise insufficient_privilege;end if;
 if not exists(select from jsonb_array_elements(batch.details) v where v ? 'id') then raise check_violation;end if;
 for r in select value from jsonb_array_elements(batch.details) where value ? 'id' loop
 target:=(r->>'id')::uuid;
 case batch.kind
 when 'asset' then
 perform 1 from public.inventory_asset_custody where organization_id=p_org and asset_id=target and location_id=p_location and version=1 for update;
 if not found then raise check_violation;end if;
 perform codezero_private.inventory_retirement_command(p_org,gen_random_uuid(),'retirement_request',jsonb_build_object('asset_id',target,'disposition','other','reason','Import '||batch.id));
 when 'attach' then
 perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
 if target is distinct from (select id from public.inventory_accessory_events where organization_id=p_org and child_id=(r->>'child_id')::uuid order by recorded_at desc,id desc limit 1)
 or (select count(*) from public.inventory_asset_custody where organization_id=p_org and location_id=p_location and asset_id in ((r->>'parent_id')::uuid,(r->>'child_id')::uuid))<>2 then raise check_violation;end if;
 perform codezero_private.inventory_catalog_command(p_org,gen_random_uuid(),'detach',jsonb_build_object('parent_id',r->>'parent_id','child_id',r->>'child_id','reason','Import '||batch.id));
 when 'product' then
 update public.inventory_products set active=false where organization_id=p_org and id=target and scope=p_scope and active
 and not exists(select from public.inventory_product_suppliers where organization_id=p_org and product_id=target)
 and not exists(select from public.inventory_lots where organization_id=p_org and product_id=target)
 and not exists(select from public.inventory_count_sessions where organization_id=p_org and product_id=target)
 and not exists(select from public.inventory_reorder_policies where organization_id=p_org and product_id=target)
 and not exists(select from codezero_private.inventory_recipes where org=p_org and (product=target or components @> jsonb_build_array(jsonb_build_object('product',target))))
 and not exists(select from codezero_private.inventory_calendar where org=p_org and product=target)
 and not exists(select from public.inventory_stock_events where organization_id=p_org and product_id=target)
 and not exists(select from public.inventory_purchase_lines where organization_id=p_org and product_id=target);
 if not found then raise check_violation;end if;
 when 'location' then
 update public.inventory_locations set active=false where organization_id=p_org and id=target and active
 and not exists(select from public.inventory_location_grants where organization_id=p_org and location_id=target)
 and not exists(select from public.inventory_transfers where organization_id=p_org and destination_id=target)
 and not exists(select from public.inventory_count_sessions where organization_id=p_org and location_id=target)
 and not exists(select from public.inventory_reorder_policies where organization_id=p_org and location_id=target)
 and not exists(select from codezero_private.inventory_recipes where org=p_org and loc=target)
 and not exists(select from codezero_private.inventory_calendar where org=p_org and loc=target)
 and not exists(select from public.inventory_stock_events where organization_id=p_org and location_id=target)
 and not exists(select from public.inventory_asset_events where organization_id=p_org and location_id=target)
 and not exists(select from public.inventory_locations where organization_id=p_org and parent_id=target)
 and not exists(select from public.inventory_purchase_orders where organization_id=p_org and location_id=target);
 if not found then raise check_violation;end if;
 end case;
 end loop;
 insert into codezero_private.inventory_exchange_log(org,loc,scope,action,kind,details,reverses)
 values(p_org,p_location,p_scope,p_action,batch.kind,batch.details,batch.id);
 return '[]';
 end if;
 if coalesce(p_action,'') not in ('preview','import') or coalesce(p_kind,'') not in ('asset','product','attach','location')
 or (p_kind in ('asset','attach') and p_scope<>'assets') or jsonb_array_length(p_data) not between 1 and 500 then raise invalid_parameter_value;end if;
 select branch_id into strict branch from public.inventory_locations where organization_id=p_org and id=p_location;
 -- A nested transaction exercises the same constraints, including duplicates within the file.
 begin
 for r in select value from jsonb_array_elements(p_data) loop
 idx:=idx+1;
 begin
 if jsonb_typeof(r) is distinct from 'object' then raise invalid_parameter_value;end if;
 if coalesce(r->>'serial','') ~ '[[:cntrl:]]' or length(coalesce(r->>'serial',''))>100 or coalesce(r->>'sku','') ~ '[[:cntrl:]]' then raise invalid_parameter_value;end if;
 fields:=r;
 if p_kind='location' then
 result:=codezero_private.inventory_setup(p_org,gen_random_uuid(),p_scope,'location',fields||jsonb_build_object('branch_id',branch,'kind','warehouse'));
 else
 if p_kind in ('asset','product') then
 select id into strict target from public.inventory_categories where organization_id=p_org and scope=p_scope and active and name=r->>'category';
 fields:=(r-'category')||jsonb_build_object('category_id',target);
 if p_kind='asset' then fields:=fields||jsonb_build_object('location_id',p_location);
 else fields:=fields||jsonb_build_object('unit_scale',coalesce(nullif(r->>'unit_scale','')::int,0),'tracks_lots',coalesce((nullif(r->>'tracks_lots',''))::boolean,false));end if;
 else
 if (select count(*) from public.inventory_asset_custody where organization_id=p_org and location_id=p_location and asset_id in ((r->>'parent_id')::uuid,(r->>'child_id')::uuid))<>2 then raise insufficient_privilege;end if;
 fields:=fields||jsonb_build_object('reason','Import');
 end if;
 result:=codezero_private.inventory_catalog_command(p_org,gen_random_uuid(),p_kind,fields);
 end if;
 items:=items||jsonb_build_array(jsonb_build_object('row',idx,'id',result->>'event_id','parent_id',fields->>'parent_id','child_id',fields->>'child_id'));
 exception when unique_violation then items:=items||jsonb_build_array(jsonb_build_object('row',idx,'error','duplicate'));
 when data_exception or integrity_constraint_violation or insufficient_privilege or no_data_found or raise_exception then
 items:=items||jsonb_build_array(jsonb_build_object('row',idx,'error',sqlstate));
 end;
 end loop;
 if p_action='preview' then raise sqlstate 'P9001';end if;
 insert into codezero_private.inventory_exchange_log(org,loc,scope,action,kind,details) values(p_org,p_location,p_scope,p_action,p_kind,items);
 exception when sqlstate 'P9001' then null;
 end;
 return items;
end $$;
create function public.inventory_exchange(p_org uuid,p_location uuid,p_scope text,p_action text,p_kind text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$select codezero_private.inventory_exchange($1,$2,$3,$4,$5,$6)$$;
revoke all on function public.inventory_exchange(uuid,uuid,text,text,text,jsonb),codezero_private.inventory_exchange(uuid,uuid,text,text,text,jsonb) from public,anon,service_role;
grant execute on function public.inventory_exchange(uuid,uuid,text,text,text,jsonb),codezero_private.inventory_exchange(uuid,uuid,text,text,text,jsonb) to authenticated;
commit;
