-- Prepared only. Reuses PR #274 snapshot contract; no discounts or customer backfill.
-- Supabase CLI generation unavailable: CLI config is on a read-only home mount.
alter table public.support_tickets
  add column if not exists plan_at_creation text;

create or replace function public.p0_capture_ticket_plan_at_creation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select p.plan_name into new.plan_at_creation
      from public.profiles p where p.id = new.user_id;
    if new.plan_at_creation is null then
      raise exception 'TICKET_PLAN_SNAPSHOT_UNAVAILABLE' using errcode = 'P0001';
    end if;
  elsif new.plan_at_creation is distinct from old.plan_at_creation
     or new.user_id is distinct from old.user_id
     or new.created_at is distinct from old.created_at then
    raise exception 'TICKET_HISTORY_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists p0_ticket_plan_at_creation on public.support_tickets;
create trigger p0_ticket_plan_at_creation
before insert or update on public.support_tickets
for each row execute function public.p0_capture_ticket_plan_at_creation();


revoke all on function public.p0_capture_ticket_plan_at_creation() from public, anon, authenticated;
-- Trigger execution is attached to the existing support RPC transaction.
-- Historical tickets retain NULL; do not derive past plans from current profiles.
