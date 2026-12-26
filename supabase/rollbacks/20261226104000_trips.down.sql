-- Reversa de 20261226104000. Primero revertir la app. Se detiene si hay viajes enviados o gastos ligados: respaldar antes.
-- Los gastos se conservan; solo se vuelve a impedir la liga con viajes.
do $$ begin
  if exists (select 1 from public.trips where status <> 'DRAFT') or exists (select 1 from public.expenses where trip_id is not null) then
    raise exception 'TRIPS_IN_USE: respalda trips, trip_items y trip_events antes de revertir';
  end if;
end $$;
drop trigger if exists expenses_trip_guard on public.expenses;
drop function if exists public.expenses_trip_guard();
alter table public.expenses drop constraint if exists expenses_trip_fk;
drop index if exists public.expenses_trip_idx;
alter table public.expenses add constraint expenses_trip_disabled check (trip_id is null);
drop function if exists public.trip_spend(uuid, uuid, text[]);
drop function if exists public.trip_item_attach(uuid, uuid, uuid, text, bigint, text);
drop function if exists public.trip_item_remove(uuid, uuid, uuid, boolean);
drop function if exists public.trip_item_save(uuid, uuid, uuid, uuid, integer, uuid, jsonb);
drop function if exists public.trip_for_items(uuid, uuid, uuid);
drop function if exists public.trip_delete_draft(uuid, uuid, uuid);
drop function if exists public.trip_transition(uuid, uuid, uuid, integer, text, text);
drop function if exists public.trip_save(uuid, uuid, uuid, integer, uuid, jsonb);
drop table if exists public.trip_events;
drop table if exists public.trip_items;
drop table if exists public.trips;
drop function if exists public.trip_items_guard();
drop function if exists public.trips_guard();
delete from public.spend_pending_uploads where target = 'TRIP_ITEM';
