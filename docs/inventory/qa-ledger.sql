-- QA-only candidate. All access stays closed; no production grants.
begin;
create table public.inventory_stock_events (
 organization_id uuid not null, id uuid not null default gen_random_uuid(),
 product_id uuid not null, location_id uuid not null, lot_id uuid,
 kind text not null check(kind in ('receive','sale','consume','waste','customer_return','supplier_return','adjust_in','adjust_out','reserve','release','fulfill','dispatch','transfer_receive')),
 quantity bigint not null check(quantity>0), reference_id uuid, destination_id uuid,
 actor_id uuid not null, reason text not null check(length(btrim(reason))>0),
 effective_at timestamptz not null default now(), recorded_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id),
 foreign key(organization_id,destination_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 check((kind in ('reserve','release','fulfill','dispatch','transfer_receive'))=(reference_id is not null)),
 check((kind='dispatch')=(destination_id is not null)),
 check(destination_id is null or destination_id<>location_id)
);
create index inventory_stock_events_history on public.inventory_stock_events(organization_id,product_id,location_id,recorded_at,id);
create table public.inventory_stock_balances (
 organization_id uuid not null,product_id uuid not null,location_id uuid not null,lot_id uuid,
 physical bigint not null default 0 check(physical>=0),reserved bigint not null default 0 check(reserved>=0 and reserved<=physical),
 available bigint generated always as (physical-reserved) stored,
 unique nulls not distinct(organization_id,product_id,location_id,lot_id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id)
);
create table public.inventory_reservations (
 organization_id uuid not null,id uuid not null,product_id uuid not null,location_id uuid not null,lot_id uuid,
 initial_quantity bigint not null check(initial_quantity>0),remaining bigint not null check(remaining>=0 and remaining<=initial_quantity),
 primary key(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id)
);
create table public.inventory_transfers (
 organization_id uuid not null,id uuid not null,product_id uuid not null,source_id uuid not null,destination_id uuid not null,lot_id uuid,
 initial_quantity bigint not null check(initial_quantity>0),remaining bigint not null check(remaining>=0 and remaining<=initial_quantity),
 primary key(organization_id,id),
 foreign key(organization_id,product_id) references public.inventory_products(organization_id,id),
 foreign key(organization_id,source_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,destination_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,product_id,lot_id) references public.inventory_lots(organization_id,product_id,id),
 check(source_id<>destination_id)
);
create function codezero_private.inventory_reject_history_change() returns trigger language plpgsql security invoker set search_path='' as $$
begin raise exception 'inventory history is append-only' using errcode='55000'; end $$;
create function codezero_private.inventory_apply_stock_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare dp bigint:=0; dr bigint:=0; lots boolean;
begin
 select tracks_lots into strict lots from public.inventory_products where organization_id=new.organization_id and id=new.product_id and active for share;
 if lots<>(new.lot_id is not null) then raise exception 'lot requirement mismatch' using errcode='23514'; end if;
 if not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.actor_id and active) then raise exception 'inactive actor' using errcode='23514'; end if;
 insert into public.inventory_stock_balances(organization_id,product_id,location_id,lot_id) values(new.organization_id,new.product_id,new.location_id,new.lot_id) on conflict do nothing;
 perform 1 from public.inventory_stock_balances where organization_id=new.organization_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id for update;
 case new.kind
 when 'receive','customer_return','adjust_in' then dp:=new.quantity;
 when 'sale','consume','waste','supplier_return','adjust_out' then dp:=-new.quantity;
 when 'reserve' then
  insert into public.inventory_reservations values(new.organization_id,new.reference_id,new.product_id,new.location_id,new.lot_id,new.quantity,new.quantity);
  dr:=new.quantity;
 when 'release','fulfill' then
  update public.inventory_reservations set remaining=remaining-new.quantity where organization_id=new.organization_id and id=new.reference_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id and remaining>=new.quantity;
  if not found then raise exception 'invalid reservation' using errcode='23514'; end if;
  dr:=-new.quantity; if new.kind='fulfill' then dp:=-new.quantity; end if;
 when 'dispatch' then
  insert into public.inventory_transfers values(new.organization_id,new.reference_id,new.product_id,new.location_id,new.destination_id,new.lot_id,new.quantity,new.quantity);
  dp:=-new.quantity;
 when 'transfer_receive' then
  update public.inventory_transfers set remaining=remaining-new.quantity where organization_id=new.organization_id and id=new.reference_id and product_id=new.product_id and destination_id=new.location_id and lot_id is not distinct from new.lot_id and remaining>=new.quantity;
  if not found then raise exception 'invalid transfer receipt' using errcode='23514'; end if;
  dp:=new.quantity;
 else raise exception 'unknown event';
 end case;
 update public.inventory_stock_balances set physical=physical+dp,reserved=reserved+dr where organization_id=new.organization_id and product_id=new.product_id and location_id=new.location_id and lot_id is not distinct from new.lot_id;
 return new;
end $$;
create trigger inventory_stock_apply after insert on public.inventory_stock_events for each row execute function codezero_private.inventory_apply_stock_event();
create trigger inventory_stock_immutable before update or delete on public.inventory_stock_events for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_stock_no_truncate before truncate on public.inventory_stock_events for each statement execute function codezero_private.inventory_reject_history_change();

create table public.inventory_asset_events (
 organization_id uuid not null,id uuid not null default gen_random_uuid(),asset_id uuid not null,
 kind text not null check(kind in ('register','assign','loan','return','relocate','condition','retire')),
 expected_version bigint not null check(expected_version>=0),
 actor_id uuid not null,custodian_id uuid,location_id uuid,condition text check(condition in ('new','good','fair','damaged','lost','maintenance')),
 due_at timestamptz,approval_ref text,reason text not null check(length(btrim(reason))>0),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,id), unique(organization_id,asset_id,expected_version),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,custodian_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id)
);
create table public.inventory_asset_custody (
 organization_id uuid not null,asset_id uuid not null,version bigint not null check(version>0),
 status text not null check(status in ('stored','assigned','loaned','retired')),
 condition text not null check(condition in ('new','good','fair','damaged','lost','maintenance')),
 location_id uuid not null,custodian_id uuid,due_at timestamptz,
 primary key(organization_id,asset_id),
 foreign key(organization_id,asset_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,location_id) references public.inventory_locations(organization_id,id),
 foreign key(organization_id,custodian_id) references public.organization_memberships(organization_id,user_id),
 check((status in ('assigned','loaned'))=(custodian_id is not null)),check((status='loaned')=(due_at is not null))
);
create function codezero_private.inventory_apply_asset_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare st public.inventory_asset_custody%rowtype;
begin
 if not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.actor_id and active) then raise exception 'inactive actor' using errcode='23514'; end if;
 perform 1 from public.inventory_assets where organization_id=new.organization_id and id=new.asset_id for update;
 if new.kind='register' then
  if new.expected_version<>0 or new.location_id is null then raise exception 'invalid registration' using errcode='23514'; end if;
  insert into public.inventory_asset_custody values(new.organization_id,new.asset_id,1,'stored',coalesce(new.condition,'good'),new.location_id,null,null);
  return new;
 end if;
 select * into st from public.inventory_asset_custody where organization_id=new.organization_id and asset_id=new.asset_id for update;
 if not found or st.version<>new.expected_version or st.status='retired' then raise exception 'stale or unavailable asset' using errcode='23514'; end if;
 case new.kind
 when 'assign','loan' then
  if st.status<>'stored' or st.condition not in ('new','good','fair') or new.location_id is null or new.custodian_id is null or not exists(select 1 from public.organization_memberships where organization_id=new.organization_id and user_id=new.custodian_id and active) then raise exception 'asset not assignable' using errcode='23514'; end if;
  if new.kind='loan' and (new.due_at is null or new.due_at<=new.recorded_at) then raise exception 'invalid loan deadline' using errcode='23514'; end if;
  st.status:=case when new.kind='loan' then 'loaned' else 'assigned' end; st.custodian_id:=new.custodian_id; st.location_id:=new.location_id;st.due_at:=case when new.kind='loan' then new.due_at else null end;
 when 'return' then
  if st.status not in ('assigned','loaned') or st.custodian_id is distinct from new.custodian_id or new.condition is null or new.location_id is null then raise exception 'invalid custody return' using errcode='23514'; end if;
  st.status:='stored';st.custodian_id:=null;st.due_at:=null;st.location_id:=new.location_id;st.condition:=new.condition;
 when 'relocate' then
  if st.status<>'stored' or new.location_id is null then raise exception 'invalid relocation' using errcode='23514'; end if;st.location_id:=new.location_id;
 when 'condition' then
  if new.condition is null then raise exception 'condition required' using errcode='23514';end if;st.condition:=new.condition;
 when 'retire' then
  if st.status<>'stored' or coalesce(btrim(new.approval_ref),'')='' then raise exception 'retirement requires return and approval reference' using errcode='23514';end if;st.status:='retired';
 else raise exception 'unknown event';
 end case;
 update public.inventory_asset_custody set version=st.version+1,status=st.status,condition=st.condition,location_id=st.location_id,custodian_id=st.custodian_id,due_at=st.due_at where organization_id=new.organization_id and asset_id=new.asset_id;
 return new;
end $$;
create trigger inventory_asset_apply after insert on public.inventory_asset_events for each row execute function codezero_private.inventory_apply_asset_event();
create trigger inventory_asset_immutable before update or delete on public.inventory_asset_events for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_asset_no_truncate before truncate on public.inventory_asset_events for each statement execute function codezero_private.inventory_reject_history_change();
do $$
declare t text;
begin
 foreach t in array array['inventory_stock_events','inventory_stock_balances','inventory_reservations','inventory_transfers','inventory_asset_events','inventory_asset_custody'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
 end loop;
end $$;
revoke all on function codezero_private.inventory_reject_history_change(),codezero_private.inventory_apply_stock_event(),codezero_private.inventory_apply_asset_event() from public,anon,authenticated,service_role;
commit;
