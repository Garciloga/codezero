-- QA candidate: purchasing, physical count reconciliation, maintenance.
-- No application grants. Authorization and feature entitlements remain release blockers.
begin;
create table public.inventory_purchase_orders (
 organization_id uuid not null references public.organizations(id),
 id uuid not null default gen_random_uuid(), supplier_id uuid not null, location_id uuid not null,
 requested_by uuid not null, approved_by uuid, approved_at timestamptz,
 status text not null default 'draft' check(status in ('draft','submitted','approved','partial','received','cancelled')),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 expected_on date, created_at timestamptz not null default now(),
 primary key(organization_id,id),unique(organization_id,id,location_id),
 foreign key(organization_id,supplier_id) references public.inventory_suppliers(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,requested_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,approved_by) references public.organization_memberships(organization_id,user_id),
 check((approved_by is null)=(approved_at is null)),
 check(status not in ('approved','partial','received') or approved_by is not null),
 check(approved_by is null or approved_by<>requested_by)
);
create table public.inventory_purchase_lines (
 organization_id uuid not null, order_id uuid not null, id uuid not null default gen_random_uuid(),
 product_id uuid not null, ordered bigint not null check(ordered>0),
 received bigint not null default 0 check(received>=0 and received<=ordered),
 unit_cost_minor bigint check(unit_cost_minor>=0),
 primary key(organization_id,order_id,id),unique(organization_id,order_id,id,product_id),
 foreign key(organization_id,order_id) references public.inventory_purchase_orders(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id)
);
create table public.inventory_purchase_receipts (
 organization_id uuid not null,id uuid not null default gen_random_uuid(),order_id uuid not null,line_id uuid not null,
 product_id uuid not null,location_id uuid not null,lot_id uuid,
 quantity bigint not null check(quantity>0),received_by uuid not null,
 delivery_reference text not null check(length(btrim(delivery_reference))>0),
 received_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id),
 foreign key(organization_id,order_id,line_id,product_id) references public.inventory_purchase_lines(organization_id,order_id,id,product_id),
 foreign key(organization_id,order_id,location_id) references public.inventory_purchase_orders(organization_id,id,location_id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id),
 foreign key(organization_id,received_by) references public.organization_memberships(organization_id,user_id)
);
create function codezero_private.inventory_purchase_order_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.status<>'draft' or new.approved_by is not null then raise exception 'order must start as draft' using errcode='23514';end if;
  return new;
 end if;
 if old.status in ('received','cancelled') then raise exception 'closed order' using errcode='23514';end if;
 if old.status<>'draft' and (new.supplier_id,new.location_id,new.requested_by,new.currency) is distinct from (old.supplier_id,old.location_id,old.requested_by,old.currency) then raise exception 'submitted order identity is frozen' using errcode='23514';end if;
 if old.approved_by is not null and (new.approved_by,new.approved_at) is distinct from (old.approved_by,old.approved_at) then raise exception 'approval is frozen' using errcode='23514';end if;
 if new.status=old.status then
  if (new.approved_by,new.approved_at) is distinct from (old.approved_by,old.approved_at) then raise exception 'invalid approval change' using errcode='23514';end if;
  return new;
 end if;
 if old.status='draft' and new.status='submitted' then
  if not exists(select 1 from public.inventory_purchase_lines where organization_id=old.organization_id and order_id=old.id) then raise exception 'empty order' using errcode='23514';end if;
 elsif old.status='submitted' and new.status='approved' then
  if not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.approved_by and active and role in ('owner','admin')) then raise exception 'invalid approver' using errcode='23514';end if;
 elsif old.status in ('draft','submitted','approved') and new.status='cancelled' then
  if exists(select 1 from public.inventory_purchase_receipts where organization_id=old.organization_id and order_id=old.id) then raise exception 'cannot cancel received order' using errcode='23514';end if;
 elsif old.status in ('approved','partial') and new.status in ('partial','received') then
  if not exists(select 1 from public.inventory_purchase_receipts where organization_id=old.organization_id and order_id=old.id)
    or (new.status='received')<>not exists(select 1 from public.inventory_purchase_lines where organization_id=old.organization_id and order_id=old.id and received<ordered)
    then raise exception 'invalid receipt status' using errcode='23514';end if;
 else raise exception 'invalid order transition' using errcode='23514';end if;
 return new;
end $$;
create trigger inventory_purchase_order_guard before insert or update on public.inventory_purchase_orders for each row execute function codezero_private.inventory_purchase_order_guard();
create function codezero_private.inventory_purchase_line_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare s text; o uuid; k uuid;
begin
 if tg_op='DELETE' then o:=old.organization_id;k:=old.order_id;else o:=new.organization_id;k:=new.order_id;end if;
 select status into strict s from public.inventory_purchase_orders where organization_id=o and id=k for update;
 if tg_op='UPDATE' and (new.organization_id,new.order_id,new.id) is distinct from (old.organization_id,old.order_id,old.id) then raise exception 'line identity frozen' using errcode='23514';end if;
 if s<>'draft' then
  if tg_op<>'UPDATE' then raise exception 'submitted lines frozen' using errcode='23514';end if;
  if s not in ('approved','partial') or (new.product_id,new.ordered,new.unit_cost_minor) is distinct from (old.product_id,old.ordered,old.unit_cost_minor) then raise exception 'submitted lines frozen' using errcode='23514';end if;
  if new.received<>coalesce((select sum(quantity) from public.inventory_purchase_receipts where organization_id=o and order_id=k and line_id=new.id),0) then raise exception 'received must match receipts' using errcode='23514';end if;
 elsif tg_op<>'DELETE' and new.received<>0 then raise exception 'draft cannot have receipts' using errcode='23514';
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger inventory_purchase_line_guard before insert or update or delete on public.inventory_purchase_lines for each row execute function codezero_private.inventory_purchase_line_guard();
create function codezero_private.inventory_apply_purchase_receipt() returns trigger language plpgsql security invoker set search_path='' as $$
declare s text;
begin
 select status into strict s from public.inventory_purchase_orders where organization_id=new.organization_id and id=new.order_id for update;
 if s not in ('approved','partial') then raise exception 'order not approved for receipt' using errcode='23514';end if;
 update public.inventory_purchase_lines set received=received+new.quantity where organization_id=new.organization_id and order_id=new.order_id and id=new.line_id and ordered-received>=new.quantity;
 if not found then raise exception 'receipt exceeds order' using errcode='23514';end if;
 insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,actor_id,reason)
 values(new.organization_id,new.id,new.product_id,new.location_id,new.lot_id,'receive',new.quantity,new.received_by,'Purchase receipt '||new.delivery_reference);
 update public.inventory_purchase_orders set status=case when exists(select 1 from public.inventory_purchase_lines where organization_id=new.organization_id and order_id=new.order_id and received<ordered) then 'partial' else 'received' end where organization_id=new.organization_id and id=new.order_id;
 return new;
end $$;
create trigger inventory_purchase_receipt_apply after insert on public.inventory_purchase_receipts for each row execute function codezero_private.inventory_apply_purchase_receipt();
create trigger inventory_purchase_receipt_immutable before update or delete on public.inventory_purchase_receipts for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_purchase_receipt_no_truncate before truncate on public.inventory_purchase_receipts for each statement execute function codezero_private.inventory_reject_history_change();

create table public.inventory_count_reconciliations (
 organization_id uuid not null,id uuid not null default gen_random_uuid(),product_id uuid not null,location_id uuid not null,lot_id uuid,
 snapshot_physical bigint not null check(snapshot_physical>=0),counted_physical bigint not null check(counted_physical>=0),
 counted_by uuid not null,approved_by uuid not null,reason text not null check(length(btrim(reason))>0),
 recorded_at timestamptz not null default clock_timestamp(),primary key(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id),
 foreign key(organization_id,counted_by) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,approved_by) references public.organization_memberships(organization_id,user_id),
 check(counted_by<>approved_by)
);
create function codezero_private.inventory_apply_count() returns trigger language plpgsql security invoker set search_path='' as $$
declare physical_now bigint; delta bigint; lots boolean;
begin
 if not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.counted_by and active) or not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.approved_by and active and role in ('owner','admin')) then raise exception 'invalid count actors' using errcode='23514';end if;
 select tracks_lots into strict lots from public.inventory_products where organization_id=new.organization_id and id=new.product_id and active for share;
 if lots<>(new.lot_id is not null) then raise exception 'lot requirement mismatch' using errcode='23514';end if;
 insert into public.inventory_stock_balances(organization_id,product_id,location_id,lot_id) values(new.organization_id,new.product_id,new.location_id,new.lot_id) on conflict do nothing;
 select physical into strict physical_now from public.inventory_stock_balances where organization_id=new.organization_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id for update;
 if physical_now<>new.snapshot_physical then raise exception 'stock changed; recount required' using errcode='23514';end if;
 delta:=new.counted_physical-physical_now;
 if delta<>0 then
 insert into public.inventory_stock_events(organization_id,id,product_id,location_id,lot_id,kind,quantity,actor_id,reason)
 values(new.organization_id,new.id,new.product_id,new.location_id,new.lot_id,case when delta>0 then 'adjust_in' else 'adjust_out' end,abs(delta),new.approved_by,'Approved count: '||new.reason);
 end if;return new;
end $$;
create trigger inventory_count_apply after insert on public.inventory_count_reconciliations for each row execute function codezero_private.inventory_apply_count();
create trigger inventory_count_immutable before update or delete on public.inventory_count_reconciliations for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_count_no_truncate before truncate on public.inventory_count_reconciliations for each statement execute function codezero_private.inventory_reject_history_change();

create table public.inventory_maintenance_jobs (
 organization_id uuid not null,id uuid not null default gen_random_uuid(),asset_id uuid not null,
 kind text not null check(kind in ('preventive','corrective','warranty','inspection')),
 status text not null default 'scheduled' check(status in ('scheduled','in_progress','completed','cancelled')),
 responsible_id uuid not null,supplier_id uuid,scheduled_at timestamptz not null,completed_at timestamptz,
 description text not null check(length(btrim(description))>0),outcome text,
 cost_minor bigint check(cost_minor>=0),currency text check(currency ~ '^[A-Z]{3}$'),
 primary key(organization_id,id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,responsible_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,supplier_id) references public.inventory_suppliers(organization_id,id),
 check((cost_minor is null)=(currency is null)),
 check((status='completed')=(completed_at is not null)),
 check(status<>'completed' or (completed_at>=scheduled_at and coalesce(btrim(outcome),'')<>''))
);
create unique index inventory_one_open_maintenance on public.inventory_maintenance_jobs(organization_id,asset_id) where status='in_progress';
do $$ declare t text;begin
 foreach t in array array['inventory_purchase_orders','inventory_purchase_lines','inventory_purchase_receipts','inventory_count_reconciliations','inventory_maintenance_jobs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
revoke all on function codezero_private.inventory_purchase_order_guard(),codezero_private.inventory_purchase_line_guard(),codezero_private.inventory_apply_purchase_receipt(),codezero_private.inventory_apply_count() from public,anon,authenticated,service_role;
commit;
