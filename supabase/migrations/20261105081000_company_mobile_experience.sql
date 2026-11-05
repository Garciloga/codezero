-- Company-level mobile presentation choice (classic / pocket).
-- Default is CLASSIC, preserving the existing employee experience until an
-- authorized company owner/admin opts into Pocket. This changes navigation,
-- not feature entitlements, employee access, or individual Prisma evidence.

create table if not exists public.organization_mobile_experience (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  experience text not null default 'classic'
    constraint organization_mobile_experience_value_check check (experience in ('classic','pocket')),
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.organization_mobile_experience enable row level security;
revoke all on table public.organization_mobile_experience from anon, authenticated;
grant select, insert, update on table public.organization_mobile_experience to authenticated;

-- Each authenticated, active company member may read ONLY that company's
-- presentation mode. No mode is leaked for an unrelated tenant.
create policy "mobile_experience_members_read"
  on public.organization_mobile_experience for select to authenticated
  using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id=organization_mobile_experience.organization_id
        and m.user_id=(select auth.uid()) and m.active=true
    )
    and exists (
      select 1 from public.profiles p
      where p.id=(select auth.uid()) and p.status='active'
    )
  );

-- Only a current, active organization owner/admin can create/change the
-- setting; server checks are additional, not a substitute for RLS.
create policy "mobile_experience_admin_insert"
  on public.organization_mobile_experience for insert to authenticated
  with check (
    updated_by=(select auth.uid())
    and exists (
      select 1 from public.organization_memberships m
      where m.organization_id=organization_mobile_experience.organization_id
        and m.user_id=(select auth.uid())
        and m.active=true and m.role in ('owner','admin')
    )
    and exists (
      select 1 from public.profiles p
      where p.id=(select auth.uid()) and p.status='active'
    )
  );

create policy "mobile_experience_admin_update"
  on public.organization_mobile_experience for update to authenticated
  using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id=organization_mobile_experience.organization_id
        and m.user_id=(select auth.uid())
        and m.active=true and m.role in ('owner','admin')
    )
    and exists (
      select 1 from public.profiles p
      where p.id=(select auth.uid()) and p.status='active'
    )
  )
  with check (
    updated_by=(select auth.uid())
    and exists (
      select 1 from public.organization_memberships m
      where m.organization_id=organization_mobile_experience.organization_id
        and m.user_id=(select auth.uid())
        and m.active=true and m.role in ('owner','admin')
    )
    and exists (
      select 1 from public.profiles p
      where p.id=(select auth.uid()) and p.status='active'
    )
  );

-- Append-only audit; users never insert, update or delete audit events.
create table if not exists public.organization_mobile_experience_audit (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  previous_experience text,
  next_experience text not null check (next_experience in ('classic','pocket')),
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now()
);
create index if not exists organization_mobile_experience_audit_org_idx
  on public.organization_mobile_experience_audit (organization_id,changed_at desc);
alter table public.organization_mobile_experience_audit enable row level security;
revoke all on table public.organization_mobile_experience_audit from anon, authenticated;
grant select on table public.organization_mobile_experience_audit to authenticated;
create policy "mobile_experience_admin_audit_read"
  on public.organization_mobile_experience_audit for select to authenticated
  using (exists (
    select 1 from public.organization_memberships m
    where m.organization_id=organization_mobile_experience_audit.organization_id
      and m.user_id=(select auth.uid()) and m.active=true
      and m.role in ('owner','admin')
  ));

create or replace function public.audit_organization_mobile_experience()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='UPDATE' then
    if new.organization_id is distinct from old.organization_id then
      raise exception 'COMPANY_SCOPE_IMMUTABLE' using errcode='42501';
    end if;
  end if;
  new.updated_at=now();
  if tg_op='INSERT' then
    insert into public.organization_mobile_experience_audit(
      organization_id,previous_experience,next_experience,changed_by
    ) values (new.organization_id,null,new.experience,new.updated_by);
  elsif new.experience is distinct from old.experience then
    insert into public.organization_mobile_experience_audit(
      organization_id,previous_experience,next_experience,changed_by
    ) values (new.organization_id,old.experience,new.experience,new.updated_by);
  end if;
  return new;
end;
$$;
revoke all on function public.audit_organization_mobile_experience() from public, anon, authenticated;
drop trigger if exists organization_mobile_experience_audit_trigger on public.organization_mobile_experience;
create trigger organization_mobile_experience_audit_trigger
  before insert or update on public.organization_mobile_experience
  for each row execute function public.audit_organization_mobile_experience();
