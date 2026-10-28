-- P0 DRAFT ONLY — do not apply remotely without reconciliation, local SQL tests and explicit approval.
-- NOT a production migration. Supabase Data API grants and RLS have separate protections.
begin;

create table if not exists public.p0_discount_grants (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('user','team')),
  target_user_id uuid null references auth.users(id),
  organization_id uuid null,
  plan_name text not null check (plan_name in ('starter','pro')),
  percent_off smallint not null check (percent_off between 5 and 80 and percent_off % 5 = 0),
  stripe_coupon_id text not null check (length(stripe_coupon_id) between 3 and 128),
  starts_at timestamptz not null,
  expires_at timestamptz null,
  active boolean not null default false,
  redemptions integer not null default 0 check (redemptions >= 0),
  max_redemptions integer null check (max_redemptions > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint p0_one_recipient check (
    (scope = 'user' and target_user_id is not null and organization_id is null) or
    (scope = 'team' and target_user_id is null and organization_id is not null)
  ),
  constraint p0_window check (expires_at is null or expires_at > starts_at),
  constraint p0_redemption_count check (max_redemptions is null or redemptions <= max_redemptions)
);
alter table public.p0_discount_grants enable row level security;
revoke all on table public.p0_discount_grants from anon, authenticated;
create index if not exists p0_discount_user_idx on public.p0_discount_grants (target_user_id, plan_name, starts_at) where active;
create index if not exists p0_discount_team_idx on public.p0_discount_grants (organization_id, plan_name, starts_at) where active;
-- Intentional zero user-facing policies: owner-only trusted service adapter (not implemented).
-- Before release: verify organization existence and owner authority, audited grants,
-- Stripe coupon once-only, single redemption claim, and webhook event idempotency.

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
  elsif new.plan_at_creation is distinct from old.plan_at_creation then
    raise exception 'TICKET_PLAN_SNAPSHOT_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists p0_ticket_plan_at_creation on public.support_tickets;
create trigger p0_ticket_plan_at_creation
before insert or update on public.support_tickets
for each row execute function public.p0_capture_ticket_plan_at_creation();

-- Do NOT retrospectively fill old rows from current profiles: that would fabricate history.
-- Review existing mutate_support_ticket SECURITY DEFINER context and profile SELECT rights;
-- validate trigger with service, owner, actor spoofing, old tickets and concurrent plan changes.
commit;
