begin;
-- Purchase lifecycle uses the existing immutable receipt and stock ledger triggers.
-- Single-scope orders only; one line at creation, additional lines are future work.
create function codezero_private.inventory_purchase_command(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); allowed text[]; loc uuid; prod uuid; supp uuid; oid uuid; lid uuid; lot uuid; scope_key text; q bigint; cost bigint; curr text; delivery text; old public.inventory_command_receipts%rowtype; answer jsonb; order_row public.inventory_purchase_orders%rowtype; line_row public.inventory_purchase_lines%rowtype; scopes integer; permission_key text;
begin
 if actor is null or p_org is null or p_request is null or p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'inventory access denied' using errcode='42501';end if;
 case p_kind
 when 'purchase' then allowed:=array['supplier_id','location_id','currency','product_id','quantity','unit_cost_minor'];
 when 'purchase_submit','purchase_approve','purchase_cancel' then allowed:=array['order_id'];
 when 'purchase_receive' then allowed:=array['order_id','line_id','lot_id','quantity','delivery_reference'];
 else raise exception 'unsupported purchase command' using errcode='22023';end case;
 if exists(select 1 from jsonb_object_keys(p_fields) k where not(k=any(allowed))) then raise exception 'unexpected purchase field' using errcode='22023';end if;
 if p_kind='purchase' then
  loc:=(p_fields->>'location_id')::uuid;prod:=(p_fields->>'product_id')::uuid;supp:=(p_fields->>'supplier_id')::uuid;curr:=p_fields->>'currency';
  select scope into scope_key from public.inventory_products where organization_id=p_org and id=prod and active;
  if not codezero_private.inventory_can(p_org,loc,scope_key,'operate') or not codezero_private.inventory_can(p_org,loc,scope_key,'view_cost') then raise exception 'inventory access denied' using errcode='42501';end if;
  if not exists(select 1 from public.inventory_suppliers where organization_id=p_org and id=supp and active) then raise exception 'inventory access denied' using errcode='42501';end if;
  if curr is null or curr !~ '^[A-Z]{3}$' then raise exception 'invalid currency' using errcode='22023';end if;
  if p_fields->>'unit_cost_minor' is not null then
   if jsonb_typeof(p_fields->'unit_cost_minor')<>'number' or p_fields->>'unit_cost_minor' !~ '^[0-9]+$' then raise exception 'invalid cost' using errcode='22023';end if;
   cost:=(p_fields->>'unit_cost_minor')::bigint;
   if cost>9007199254740991 then raise exception 'invalid cost' using errcode='22023';end if;
  end if;
 else
  oid:=(p_fields->>'order_id')::uuid;
  select * into order_row from public.inventory_purchase_orders where organization_id=p_org and id=oid for update;
  if not found then raise exception 'inventory access denied' using errcode='42501';end if;
  loc:=order_row.location_id;
  select count(distinct p.scope),min(p.scope) into scopes,scope_key from public.inventory_purchase_lines l join public.inventory_products p on p.organization_id=l.organization_id and p.id=l.product_id where l.organization_id=p_org and l.order_id=oid;
  permission_key:=case when p_kind in ('purchase_approve','purchase_cancel') then 'approve' else 'operate' end;
  if scopes<>1 or not codezero_private.inventory_can(p_org,loc,scope_key,permission_key) then raise exception 'inventory access denied' using errcode='42501';end if;
  if p_kind='purchase_approve' and (not codezero_private.inventory_can(p_org,loc,scope_key,'view_cost') or actor=order_row.requested_by) then raise exception 'inventory access denied' using errcode='42501';end if;
  if p_kind='purchase_receive' then
   lid:=(p_fields->>'line_id')::uuid;lot:=nullif(p_fields->>'lot_id','')::uuid;delivery:=btrim(p_fields->>'delivery_reference');
   select * into line_row from public.inventory_purchase_lines where organization_id=p_org and order_id=oid and id=lid;
   if not found then raise exception 'inventory access denied' using errcode='42501';end if;
   if delivery is null or length(delivery) not between 1 and 200 then raise exception 'invalid delivery reference' using errcode='22023';end if;
  end if;
 end if;
 if p_kind in ('purchase','purchase_receive') then
  if jsonb_typeof(p_fields->'quantity') is distinct from 'number' or coalesce(p_fields->>'quantity','') !~ '^[0-9]+$' then raise exception 'invalid quantity' using errcode='22023';end if;
  q:=(p_fields->>'quantity')::bigint;if q<1 or q>9007199254740991 then raise exception 'invalid quantity' using errcode='22023';end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
  if old.command_kind<>p_kind or old.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
  return old.result;
 end if;
 case p_kind
 when 'purchase' then
  oid:=gen_random_uuid();lid:=gen_random_uuid();
  insert into public.inventory_purchase_orders(organization_id,id,supplier_id,location_id,requested_by,currency)
   values(p_org,oid,supp,loc,actor,curr);
  insert into public.inventory_purchase_lines(organization_id,order_id,id,product_id,ordered,unit_cost_minor)
   values(p_org,oid,lid,prod,q,cost);
 when 'purchase_submit' then
  if order_row.status<>'draft' then raise exception 'invalid order stage' using errcode='23514';end if;
  update public.inventory_purchase_orders set status='submitted' where organization_id=p_org and id=oid;
 when 'purchase_approve' then
  if order_row.status<>'submitted' then raise exception 'invalid order stage' using errcode='23514';end if;
  update public.inventory_purchase_orders set status='approved',approved_by=actor,approved_at=now() where organization_id=p_org and id=oid;
 when 'purchase_cancel' then
  if order_row.status not in ('draft','submitted','approved') then raise exception 'invalid order stage' using errcode='23514';end if;
  update public.inventory_purchase_orders set status='cancelled' where organization_id=p_org and id=oid;
 when 'purchase_receive' then
  insert into public.inventory_purchase_receipts(organization_id,order_id,line_id,product_id,location_id,lot_id,quantity,received_by,delivery_reference)
   values(p_org,oid,lid,line_row.product_id,loc,lot,q,actor,delivery);
 end case;
 answer:=jsonb_build_object('ok',true,'event_id',oid,'order_id',oid,'line_id',lid);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,p_kind,p_fields,answer);
 return answer;
end $$;
revoke all on function codezero_private.inventory_purchase_command(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_purchase_command(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.inventory_submit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select case when p_kind in ('asset','product','supplier','contact','attach','detach') then codezero_private.inventory_catalog_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('purchase','purchase_submit','purchase_approve','purchase_cancel','purchase_receive') then codezero_private.inventory_purchase_command(p_org,p_request,p_kind,p_fields)
 else codezero_private.inventory_execute_command(p_org,p_request,p_kind,p_fields) end;
$$;
commit;