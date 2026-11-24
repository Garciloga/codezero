begin;
alter table public.inventory_stock_balances add column revision bigint not null default 0 check(revision>=0);
create function codezero_private.inventory_balance_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.revision:=old.revision+1;return new;end $$;
create trigger inventory_balance_revision before update on public.inventory_stock_balances for each row execute function codezero_private.inventory_balance_revision();
revoke all on function codezero_private.inventory_balance_revision() from public,anon,authenticated,service_role;
create table public.inventory_count_sessions(
 organization_id uuid not null,id uuid not null default gen_random_uuid(),product_id uuid not null,location_id uuid not null,lot_id uuid,
 snapshot_physical bigint not null check(snapshot_physical>=0),snapshot_revision bigint not null check(snapshot_revision>=0),
 counted_by uuid not null,counted_physical bigint check(counted_physical>=0),approved_by uuid,status text not null default 'open' check(status in ('open','submitted','approved','cancelled')),
 reason text not null,created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id),
 foreign key(organization_id,counted_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,approved_by) references public.organization_memberships(organization_id,user_id),
 check(approved_by is null or approved_by<>counted_by),check((status='approved')=(approved_by is not null)),
 check(status not in ('submitted','approved') or counted_physical is not null)
);
alter table public.inventory_count_sessions enable row level security;
revoke all on public.inventory_count_sessions from public,anon,authenticated,service_role;
create function codezero_private.inventory_flow_command(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); allowed text[]; loc uuid; dest uuid; prod uuid; lot uuid; ref uuid; item uuid:=gen_random_uuid(); scope_key text; q bigint; why text; balance public.inventory_stock_balances%rowtype; tr public.inventory_transfers%rowtype; cs public.inventory_count_sessions%rowtype; old public.inventory_command_receipts%rowtype; answer jsonb; needs_lot boolean;
begin
 if actor is null or p_org is null or p_request is null or p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'inventory access denied' using errcode='42501';end if;
 case p_kind
 when 'dispatch' then allowed:=array['product_id','location_id','destination_id','lot_id','quantity','reason'];
 when 'transfer_receive' then allowed:=array['transfer_id','quantity','reason'];
 when 'count_open' then allowed:=array['product_id','location_id','lot_id','reason'];
 when 'count_submit' then allowed:=array['session_id','quantity'];
 when 'count_approve','count_cancel' then allowed:=array['session_id'];
 else raise exception 'unsupported flow command' using errcode='22023';end case;
 if exists(select 1 from jsonb_object_keys(p_fields) k where not(k=any(allowed))) then raise exception 'unexpected field' using errcode='22023';end if;
 if p_kind in ('dispatch','count_open') then
 prod:=(p_fields->>'product_id')::uuid;loc:=(p_fields->>'location_id')::uuid;lot:=nullif(p_fields->>'lot_id','')::uuid;
 elsif p_kind='transfer_receive' then
 ref:=(p_fields->>'transfer_id')::uuid;
 select * into tr from public.inventory_transfers where organization_id=p_org and id=ref;
 prod:=tr.product_id;loc:=tr.destination_id;lot:=tr.lot_id;
 else
 ref:=(p_fields->>'session_id')::uuid;
 select * into cs from public.inventory_count_sessions where organization_id=p_org and id=ref;
 prod:=cs.product_id;loc:=cs.location_id;lot:=cs.lot_id;
 end if;
 select scope,tracks_lots into scope_key,needs_lot from public.inventory_products where organization_id=p_org and id=prod and active;
 if not codezero_private.inventory_can(p_org,loc,scope_key,case when p_kind='count_approve' then 'approve' else 'operate' end) then raise exception 'inventory access denied' using errcode='42501';end if;
 if needs_lot is distinct from (lot is not null) then raise exception 'invalid lot' using errcode='23514';end if;
 if p_kind='dispatch' then
 dest:=(p_fields->>'destination_id')::uuid;
 if dest=loc or not codezero_private.inventory_can(p_org,dest,scope_key,'view') then raise exception 'destination denied' using errcode='42501';end if;
 end if;
 if p_kind in ('count_submit','count_cancel') and cs.counted_by is distinct from actor then raise exception 'count access denied' using errcode='42501';end if;
 if p_kind='count_approve' and cs.counted_by=actor then raise exception 'self approval denied' using errcode='42501';end if;
 if p_kind in ('dispatch','transfer_receive','count_submit') then
 if jsonb_typeof(p_fields->'quantity') is distinct from 'number' or coalesce(p_fields->>'quantity','') !~ '^[0-9]+$' then raise exception 'invalid quantity' using errcode='22023';end if;
 q:=(p_fields->>'quantity')::bigint;
 if q>9007199254740991 or (p_kind<>'count_submit' and q<1) then raise exception 'invalid quantity' using errcode='22023';end if;end if;
 if p_kind in ('dispatch','transfer_receive','count_open') then
 why:=btrim(p_fields->>'reason');if coalesce(length(why),0) not between 1 and 500 then raise exception 'invalid reason' using errcode='22023';end if;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
 if old.command_kind<>p_kind or old.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
 return old.result;end if;
 case p_kind
 when 'dispatch' then
 ref:=item;
 insert into public.inventory_stock_events(organization_id,product_id,location_id,lot_id,kind,quantity,reference_id,destination_id,actor_id,reason) values(p_org,prod,loc,lot,'dispatch',q,ref,dest,actor,why);
 when 'transfer_receive' then
 insert into public.inventory_stock_events(organization_id,product_id,location_id,lot_id,kind,quantity,reference_id,actor_id,reason) values(p_org,prod,loc,lot,'transfer_receive',q,ref,actor,why);
 when 'count_open' then
 insert into public.inventory_stock_balances(organization_id,product_id,location_id,lot_id) values(p_org,prod,loc,lot) on conflict do nothing;
 select * into strict balance from public.inventory_stock_balances where organization_id=p_org and product_id=prod and location_id=loc and lot_id is not distinct from lot for update;
 ref:=item;
 insert into public.inventory_count_sessions(organization_id,id,product_id,location_id,lot_id,snapshot_physical,snapshot_revision,counted_by,reason) values(p_org,ref,prod,loc,lot,balance.physical,balance.revision,actor,why);
 when 'count_submit' then
 update public.inventory_count_sessions set counted_physical=q,status='submitted' where organization_id=p_org and id=ref and status='open' and counted_by=actor;
 if not found then raise exception 'invalid count stage' using errcode='23514';end if;
 when 'count_cancel' then
 update public.inventory_count_sessions set status='cancelled' where organization_id=p_org and id=ref and status in ('open','submitted') and counted_by=actor;
 if not found then raise exception 'invalid count stage' using errcode='23514';end if;
 when 'count_approve' then
 select * into strict cs from public.inventory_count_sessions where organization_id=p_org and id=ref for update;
 if cs.status<>'submitted' then raise exception 'invalid count stage' using errcode='23514';end if;
 select * into strict balance from public.inventory_stock_balances where organization_id=p_org and product_id=prod and location_id=loc and lot_id is not distinct from lot for update;
 if balance.revision<>cs.snapshot_revision then raise exception 'stock changed; recount required' using errcode='23514';end if;
 insert into public.inventory_count_reconciliations(organization_id,id,product_id,location_id,lot_id,snapshot_physical,counted_physical,counted_by,approved_by,reason) values(p_org,item,prod,loc,lot,cs.snapshot_physical,cs.counted_physical,cs.counted_by,actor,cs.reason);
 -- Even a zero-difference reconciliation invalidates competing snapshots.
 if cs.counted_physical=cs.snapshot_physical then
 update public.inventory_stock_balances set revision=revision where organization_id=p_org and product_id=prod and location_id=loc and lot_id is not distinct from lot;end if;
 update public.inventory_count_sessions set approved_by=actor,status='approved' where organization_id=p_org and id=ref;
 end case;
 answer:=jsonb_build_object('ok',true,'event_id',item,'reference_id',ref);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,p_kind,p_fields,answer);
 return answer;
end $$;
revoke all on function codezero_private.inventory_flow_command(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_flow_command(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.inventory_submit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select case when p_kind in ('asset','product','supplier','contact','attach','detach') then codezero_private.inventory_catalog_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('purchase','purchase_submit','purchase_approve','purchase_cancel','purchase_receive') then codezero_private.inventory_purchase_command(p_org,p_request,p_kind,p_fields)
 when p_kind in ('dispatch','transfer_receive','count_open','count_submit','count_approve','count_cancel') then codezero_private.inventory_flow_command(p_org,p_request,p_kind,p_fields)
 else codezero_private.inventory_execute_command(p_org,p_request,p_kind,p_fields) end;
$$;
commit;