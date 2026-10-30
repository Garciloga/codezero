-- Production/QA parity for Prisma team-sharing revocation on member reactivation.
-- The 20261101000000 sharing RPCs check membership.last_activated_at.
-- Additive, no existing membership row is modified by this migration.
alter table public.organization_memberships
  add column if not exists last_activated_at timestamptz;

create or replace function codezero_private.mark_prisma_membership_activation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.active is true then
      new.last_activated_at := now();
    end if;
  elsif new.active is true and old.active is distinct from true then
    new.last_activated_at := now();
  end if;
  return new;
end $$;

revoke all on function codezero_private.mark_prisma_membership_activation()
  from public, anon, authenticated;
grant execute on function codezero_private.mark_prisma_membership_activation()
  to service_role;

drop trigger if exists prisma_membership_activation_epoch on public.organization_memberships;
create trigger prisma_membership_activation_epoch
  before insert or update of active on public.organization_memberships
  for each row execute function codezero_private.mark_prisma_membership_activation();
