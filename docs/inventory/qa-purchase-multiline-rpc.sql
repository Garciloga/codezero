begin;
-- Multi-line purchase orders, draft line edits, order detail with receipt history and supplier terms.
-- Additive. Relies on existing guards: lines frozen after draft, approver<>requester, receipts immutable.
create function codezero_private.inventory_purchase_terms_check(p_org uuid,p_product uuid,p_supplier uuid,p_qty bigint)
returns void language plpgsql stable security invoker set search_path='' as $$
declare t public.inventory_product_suppliers%rowtype;
begin
 select * into t from public.inventory_product_suppliers where organization_id=p_org and product_id=p_product and supplier_id=p_supplier;
 if found and (p_qty<t.minimum_units or p_qty%t.pack_units<>0) then raise exception 'supplier terms: minimum % pack %',t.minimum_units,t.pack_units using errcode='23514';end if;
end $$;
create function codezero_private.inventory_purchase_create(p_org uuid,p_request uuid,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); loc uuid; supp uuid; curr text; expected date; ln jsonb; prod uuid; q bigint; cost bigint; scope_key text; first_scope text; oid uuid:=gen_random_uuid(); seen uuid[]:='{}'; previous public.inventory_command_receipts%rowtype; answer jsonb; ids jsonb:='[]'; lid uuid;
begin
 if actor is null or p_org is null or p_request is null or jsonb_typeof(p_fields) is distinct from 'object'
  or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('supplier_id','location_id','currency','expected_on','lines'))
  or jsonb_typeof(p_fields->'lines') is distinct from 'array' or jsonb_array_length(p_fields->'lines') not between 1 and 50 then raise exception 'invalid purchase input' using errcode='22023';end if;
 begin loc:=(p_fields->>'location_id')::uuid;supp:=(p_fields->>'supplier_id')::uuid;expected:=nullif(p_fields->>'expected_on','')::date;exception when others then raise exception 'invalid purchase input' using errcode='22023';end;
 curr:=p_fields->>'currency';
 if loc is null or supp is null or curr is null or curr !~ '^[A-Z]{3}$' then raise exception 'invalid purchase input' using errcode='22023';end if;
 for ln in select * from jsonb_array_elements(p_fields->'lines') loop
  if jsonb_typeof(ln) is distinct from 'object' or exists(select 1 from jsonb_object_keys(ln) k where k not in ('product_id','quantity','unit_cost_minor'))
   or jsonb_typeof(ln->'quantity') is distinct from 'number' or coalesce(ln->>'quantity','') !~ '^[0-9]+$'
   or (ln ? 'unit_cost_minor' and ln->'unit_cost_minor'<>'null'::jsonb and (jsonb_typeof(ln->'unit_cost_minor')<>'number' or ln->>'unit_cost_minor' !~ '^[0-9]+$')) then raise exception 'invalid purchase line' using errcode='22023';end if;
  begin prod:=(ln->>'product_id')::uuid;exception when others then raise exception 'invalid purchase line' using errcode='22023';end;
  q:=(ln->>'quantity')::bigint;
  if prod is null or prod=any(seen) or q<1 or q>9007199254740991 or coalesce((ln->>'unit_cost_minor')::numeric,0)>9007199254740991 then raise exception 'invalid purchase line' using errcode='22023';end if;
  seen:=seen||prod;
  select p.scope into scope_key from public.inventory_products p where p.organization_id=p_org and p.id=prod and p.active;
  if scope_key is null or (first_scope is not null and scope_key<>first_scope) then raise exception 'inventory access denied' using errcode='42501';end if;
  first_scope:=scope_key;
 end loop;
 if not codezero_private.inventory_can(p_org,loc,first_scope,'operate') or not codezero_private.inventory_can(p_org,loc,first_scope,'view_cost')
  or not exists(select 1 from public.inventory_suppliers s where s.organization_id=p_org and s.id=supp and s.active) then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'purchase_multi' or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 for ln in select * from jsonb_array_elements(p_fields->'lines') loop perform codezero_private.inventory_purchase_terms_check(p_org,(ln->>'product_id')::uuid,supp,(ln->>'quantity')::bigint);end loop;
 insert into public.inventory_purchase_orders(organization_id,id,supplier_id,location_id,requested_by,currency,expected_on) values(p_org,oid,supp,loc,actor,curr,expected);
 for ln in select * from jsonb_array_elements(p_fields->'lines') loop
  lid:=gen_random_uuid();
  insert into public.inventory_purchase_lines(organization_id,order_id,id,product_id,ordered,unit_cost_minor) values(p_org,oid,lid,(ln->>'product_id')::uuid,(ln->>'quantity')::bigint,nullif(ln->>'unit_cost_minor','')::bigint);
  ids:=ids||to_jsonb(lid);
 end loop;
 answer:=jsonb_build_object('ok',true,'event_id',oid,'order_id',oid,'line_ids',ids);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'purchase_multi',p_fields,answer);
 return answer;
end $$;
create function codezero_private.inventory_purchase_line_set(p_org uuid,p_request uuid,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); oid uuid; prod uuid; q bigint; cost bigint; o public.inventory_purchase_orders%rowtype; scope_key text; previous public.inventory_command_receipts%rowtype; answer jsonb; existing uuid;
begin
 if actor is null or p_org is null or p_request is null or jsonb_typeof(p_fields) is distinct from 'object'
  or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('order_id','product_id','quantity','unit_cost_minor'))
  or jsonb_typeof(p_fields->'quantity') is distinct from 'number' or coalesce(p_fields->>'quantity','') !~ '^[0-9]+$'
  or (p_fields ? 'unit_cost_minor' and p_fields->'unit_cost_minor'<>'null'::jsonb and (jsonb_typeof(p_fields->'unit_cost_minor')<>'number' or p_fields->>'unit_cost_minor' !~ '^[0-9]+$')) then raise exception 'invalid purchase line' using errcode='22023';end if;
 begin oid:=(p_fields->>'order_id')::uuid;prod:=(p_fields->>'product_id')::uuid;exception when others then raise exception 'invalid purchase line' using errcode='22023';end;
 q:=(p_fields->>'quantity')::bigint;cost:=nullif(p_fields->>'unit_cost_minor','')::bigint;
 if oid is null or prod is null or q>9007199254740991 then raise exception 'invalid purchase line' using errcode='22023';end if;
 select * into o from public.inventory_purchase_orders where organization_id=p_org and id=oid for update;
 if not found then raise exception 'inventory access denied' using errcode='42501';end if;
 select p.scope into scope_key from public.inventory_products p where p.organization_id=p_org and p.id=prod and p.active;
 if scope_key is null or exists(select 1 from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id where l.organization_id=p_org and l.order_id=oid and p.scope<>scope_key)
  or not codezero_private.inventory_can(p_org,o.location_id,scope_key,'operate') or not codezero_private.inventory_can(p_org,o.location_id,scope_key,'view_cost') then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'purchase_line_set' or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 if o.status<>'draft' then raise exception 'invalid order stage' using errcode='23514';end if;
 select id into existing from public.inventory_purchase_lines where organization_id=p_org and order_id=oid and product_id=prod;
 if q=0 then
  if existing is null then raise exception 'invalid purchase line' using errcode='22023';end if;
  if (select count(*) from public.inventory_purchase_lines where organization_id=p_org and order_id=oid)=1 then raise exception 'order needs one line' using errcode='23514';end if;
  delete from public.inventory_purchase_lines where organization_id=p_org and order_id=oid and id=existing;
 else
  perform codezero_private.inventory_purchase_terms_check(p_org,prod,o.supplier_id,q);
  if existing is null then
   if (select count(*) from public.inventory_purchase_lines where organization_id=p_org and order_id=oid)>=50 then raise exception 'too many lines' using errcode='23514';end if;
   existing:=gen_random_uuid();
   insert into public.inventory_purchase_lines(organization_id,order_id,id,product_id,ordered,unit_cost_minor) values(p_org,oid,existing,prod,q,cost);
  else update public.inventory_purchase_lines set ordered=q,unit_cost_minor=cost where organization_id=p_org and order_id=oid and id=existing;
  end if;
 end if;
 answer:=jsonb_build_object('ok',true,'event_id',existing,'order_id',oid,'line_id',existing);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'purchase_line_set',p_fields,answer);
 return answer;
end $$;
create function codezero_private.inventory_purchase_read(p_org uuid,p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); o public.inventory_purchase_orders%rowtype; scope_key text; cost_ok boolean; answer jsonb;
begin
 select * into o from public.inventory_purchase_orders where organization_id=p_org and id=p_order;
 if actor is null or not found then raise exception 'inventory access denied' using errcode='42501';end if;
 select min(p.scope) into scope_key from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id where l.organization_id=p_org and l.order_id=p_order;
 if scope_key is null or not codezero_private.inventory_can(p_org,o.location_id,scope_key,'view') then raise exception 'inventory access denied' using errcode='42501';end if;
 cost_ok:=codezero_private.inventory_can(p_org,o.location_id,scope_key,'view_cost');
 select jsonb_build_object('id',o.id,'status',o.status,'currency',o.currency,'expected_on',o.expected_on,'created_at',o.created_at,'approved_at',o.approved_at,'location_id',o.location_id,'scope',scope_key,
  'supplier',(select jsonb_build_object('id',s.id,'name',s.name,'lead_days',s.lead_days,'payment_terms',case when cost_ok then s.payment_terms end) from public.inventory_suppliers s where s.organization_id=p_org and s.id=o.supplier_id),
  'requested_by',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=o.requested_by),
  'approved_by',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=o.approved_by),
  'lines',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'product_id',l.product_id,'product_name',p.name,'sku',p.sku,'unit',p.unit,'unit_scale',p.unit_scale,'tracks_lots',p.tracks_lots,'ordered',l.ordered,'received',l.received,
    'unit_cost_minor',case when cost_ok then l.unit_cost_minor end,
    'terms',(select jsonb_build_object('pack_units',t.pack_units,'minimum_units',t.minimum_units,'lead_days',t.lead_days,'supplier_sku',t.supplier_sku) from public.inventory_product_suppliers t where t.organization_id=p_org and t.product_id=l.product_id and t.supplier_id=o.supplier_id)) order by p.name,l.id),'[]'::jsonb)
    from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id where l.organization_id=p_org and l.order_id=o.id),
  'receipts',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'line_id',r.line_id,'quantity',r.quantity,'lot_id',r.lot_id,'delivery_reference',r.delivery_reference,'received_at',r.received_at,
    'received_by',(select coalesce(nullif(m.display_name,''),'Colaborador') from public.organization_memberships m where m.organization_id=p_org and m.user_id=r.received_by)) order by r.received_at desc,r.id),'[]'::jsonb)
    from public.inventory_purchase_receipts r where r.organization_id=p_org and r.order_id=o.id),
  'can_edit',o.status='draft' and cost_ok and codezero_private.inventory_can(p_org,o.location_id,scope_key,'operate'),
  'can_submit',o.status='draft' and codezero_private.inventory_can(p_org,o.location_id,scope_key,'operate'),
  'can_approve',o.status='submitted' and o.requested_by<>actor and cost_ok and codezero_private.inventory_can(p_org,o.location_id,scope_key,'approve'),
  'can_cancel',o.status in ('draft','submitted','approved') and not exists(select 1 from public.inventory_purchase_receipts r where r.organization_id=p_org and r.order_id=o.id) and codezero_private.inventory_can(p_org,o.location_id,scope_key,'approve'),
  'can_receive',o.status in ('approved','partial') and codezero_private.inventory_can(p_org,o.location_id,scope_key,'operate')) into answer;
 return answer;
end $$;
create function codezero_private.inventory_supplier_terms_set(p_org uuid,p_request uuid,p_fields jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); prod uuid; supp uuid; scope_key text; pack bigint; minimum bigint; lead integer; sku text; previous public.inventory_command_receipts%rowtype; answer jsonb;
begin
 if actor is null or p_org is null or p_request is null or jsonb_typeof(p_fields) is distinct from 'object'
  or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('product_id','supplier_id','supplier_sku','pack_units','minimum_units','lead_days'))
  or coalesce(p_fields->>'pack_units','') !~ '^[0-9]+$' or coalesce(p_fields->>'minimum_units','') !~ '^[0-9]+$' or coalesce(p_fields->>'lead_days','') !~ '^[0-9]+$' then raise exception 'invalid supplier terms' using errcode='22023';end if;
 begin prod:=(p_fields->>'product_id')::uuid;supp:=(p_fields->>'supplier_id')::uuid;exception when others then raise exception 'invalid supplier terms' using errcode='22023';end;
 pack:=(p_fields->>'pack_units')::bigint;minimum:=(p_fields->>'minimum_units')::bigint;sku:=nullif(btrim(coalesce(p_fields->>'supplier_sku','')),'');
 if pack<1 or pack>9007199254740991 or minimum>9007199254740991 or (p_fields->>'lead_days')::numeric>3650 or length(coalesce(sku,''))>100 then raise exception 'invalid supplier terms' using errcode='22023';end if;
 lead:=(p_fields->>'lead_days')::integer;
 select p.scope into scope_key from public.inventory_products p where p.organization_id=p_org and p.id=prod and p.active;
 if scope_key is null or not codezero_private.inventory_setup_allowed(p_org,scope_key) or not exists(select 1 from public.inventory_suppliers s where s.organization_id=p_org and s.id=supp and s.active) then raise exception 'inventory access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if previous.command_kind<>'supplier_terms' or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return previous.result;
 end if;
 insert into public.inventory_product_suppliers(organization_id,product_id,supplier_id,supplier_sku,pack_units,minimum_units,lead_days) values(p_org,prod,supp,sku,pack,minimum,lead)
 on conflict(organization_id,product_id,supplier_id) do update set supplier_sku=excluded.supplier_sku,pack_units=excluded.pack_units,minimum_units=excluded.minimum_units,lead_days=excluded.lead_days;
 answer:=jsonb_build_object('ok',true,'event_id',p_request);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'supplier_terms',p_fields,answer);
 return answer;
end $$;
create function public.inventory_purchase_create(p_org uuid,p_request uuid,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_purchase_create(p_org,p_request,p_fields); $$;
create function public.inventory_purchase_line_set(p_org uuid,p_request uuid,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_purchase_line_set(p_org,p_request,p_fields); $$;
create function public.inventory_purchase_read(p_org uuid,p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_purchase_read(p_org,p_order); $$;
create function public.inventory_supplier_terms_set(p_org uuid,p_request uuid,p_fields jsonb) returns jsonb language sql volatile security invoker set search_path='' as $$ select codezero_private.inventory_supplier_terms_set(p_org,p_request,p_fields); $$;
revoke all on function codezero_private.inventory_purchase_terms_check(uuid,uuid,uuid,bigint),codezero_private.inventory_purchase_create(uuid,uuid,jsonb),codezero_private.inventory_purchase_line_set(uuid,uuid,jsonb),codezero_private.inventory_purchase_read(uuid,uuid),codezero_private.inventory_supplier_terms_set(uuid,uuid,jsonb),public.inventory_purchase_create(uuid,uuid,jsonb),public.inventory_purchase_line_set(uuid,uuid,jsonb),public.inventory_purchase_read(uuid,uuid),public.inventory_supplier_terms_set(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_purchase_create(uuid,uuid,jsonb),codezero_private.inventory_purchase_line_set(uuid,uuid,jsonb),codezero_private.inventory_purchase_read(uuid,uuid),codezero_private.inventory_supplier_terms_set(uuid,uuid,jsonb),public.inventory_purchase_create(uuid,uuid,jsonb),public.inventory_purchase_line_set(uuid,uuid,jsonb),public.inventory_purchase_read(uuid,uuid),public.inventory_supplier_terms_set(uuid,uuid,jsonb) to authenticated;
commit;
