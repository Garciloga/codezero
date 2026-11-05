-- Free organizations are deliberately separate from contracted organizations.
-- They grant no access to paid company RLS, billing, seats or enterprise features.
create table if not exists public.free_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 120 and name=btrim(name)),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.free_organization_memberships (
  organization_id uuid not null references public.free_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  role text not null check (role in ('owner','employee')),
  joined_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);
create index if not exists free_org_memberships_user_idx
  on public.free_organization_memberships(user_id,organization_id);
create table if not exists public.free_organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.free_organizations(id) on delete cascade,
  email text not null check (email=lower(btrim(email)) and length(email) <= 200),
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id),
  revoked_at timestamptz,
  check (accepted_at is null or accepted_by is not null)
);
create index if not exists free_org_invites_pending_idx
  on public.free_organization_invitations(organization_id,expires_at)
  where accepted_at is null and revoked_at is null;
create table if not exists public.free_organization_audit (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.free_organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  target_id uuid references auth.users(id),
  action text not null,
  created_at timestamptz not null default now()
);
create index if not exists free_org_audit_org_idx on public.free_organization_audit(organization_id,created_at desc);

alter table public.free_organizations enable row level security;
alter table public.free_organization_memberships enable row level security;
alter table public.free_organization_invitations enable row level security;
alter table public.free_organization_audit enable row level security;
-- No direct browser access: only server-side service role with verified session + RPC.
revoke all on table public.free_organizations, public.free_organization_memberships,
  public.free_organization_invitations, public.free_organization_audit from public, anon, authenticated;
grant select, insert, update, delete on table public.free_organizations,
 public.free_organization_memberships, public.free_organization_invitations,
 public.free_organization_audit to service_role;
grant usage, select on sequence public.free_organization_audit_id_seq to service_role;

create or replace function public.free_org_create(p_actor uuid,p_name text)
returns uuid language plpgsql set search_path to '' as $$
declare v_org uuid;
begin
  if p_name is null or length(btrim(p_name)) not between 2 and 120 then
    raise exception 'INVALID_NAME';
  end if;
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=p_actor and p.status='active' and u.email_confirmed_at is not null
  ) then raise exception 'EMAIL_UNVERIFIED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor::text,0));
  if exists (select 1 from public.free_organizations where owner_id=p_actor) then
    raise exception 'ONE_FREE_ORGANIZATION';
  end if;
  insert into public.free_organizations(owner_id,name) values(p_actor,btrim(p_name))
  returning id into v_org;
  insert into public.free_organization_memberships(organization_id,user_id,display_name,role)
  select v_org,p_actor,left(coalesce(nullif(btrim(p.full_name),''),'Responsable'),120),'owner'
  from public.profiles p where p.id=p_actor;
  insert into public.free_organization_audit(organization_id,actor_id,action)
  values(v_org,p_actor,'free_created');
  return v_org;
end $$;

create or replace function public.free_org_invite(p_actor uuid,p_org uuid,p_email text)
returns uuid language plpgsql set search_path to '' as $$
declare v_invite uuid; v_email text:=lower(btrim(coalesce(p_email,'')));
        v_occupied integer;
begin
  if length(v_email)>200 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'INVALID_EMAIL';
  end if;
  perform 1 from public.free_organizations
    where id=p_org and owner_id=p_actor and active for update;
  if not found then raise exception 'FORBIDDEN'; end if;
  if exists (select 1 from public.free_organization_memberships m
     join auth.users u on u.id=m.user_id
     where m.organization_id=p_org and lower(u.email)=v_email) then
    raise exception 'ALREADY_MEMBER';
  end if;
  select id into v_invite from public.free_organization_invitations
    where organization_id=p_org and email=v_email and accepted_at is null
     and revoked_at is null and expires_at>now()
    order by created_at desc limit 1;
  if v_invite is not null then return v_invite; end if;
  select (
    (select count(*) from public.free_organization_memberships
      where organization_id=p_org and role='employee')
    + (select count(distinct i.email) from public.free_organization_invitations i
      where i.organization_id=p_org and i.accepted_at is null
      and i.revoked_at is null and i.expires_at>now()
      and not exists (select 1 from public.free_organization_memberships m
        join auth.users u on u.id=m.user_id
        where m.organization_id=p_org and lower(u.email)=i.email))
  ) into v_occupied;
  if v_occupied>=5 then raise exception 'FREE_SEAT_LIMIT'; end if;
  insert into public.free_organization_invitations
    (organization_id,email,invited_by) values(p_org,v_email,p_actor)
    returning id into v_invite;
  insert into public.free_organization_audit(organization_id,actor_id,action)
  values(p_org,p_actor,'free_invited');
  return v_invite;
end $$;

create or replace function public.free_org_accept(p_actor uuid,p_invite uuid)
returns uuid language plpgsql set search_path to '' as $$
declare v_record public.free_organization_invitations%rowtype;
        v_email text; v_name text; v_occupied integer;
begin
  select organization_id into v_record.organization_id
  from public.free_organization_invitations where id=p_invite;
  if v_record.organization_id is null then raise exception 'INVITATION_UNAVAILABLE'; end if;
  perform 1 from public.free_organizations where id=v_record.organization_id and active for update;
  if not found then raise exception 'INVITATION_UNAVAILABLE'; end if;
  select * into v_record from public.free_organization_invitations where id=p_invite for update;
  if v_record.revoked_at is not null or v_record.accepted_at is not null or v_record.expires_at<=now()
     then raise exception 'INVITATION_UNAVAILABLE'; end if;
  select lower(u.email),left(coalesce(nullif(btrim(p.full_name),''),'Colaborador'),120)
    into v_email,v_name from auth.users u join public.profiles p on p.id=u.id
    where u.id=p_actor and u.email_confirmed_at is not null and p.status='active';
  if v_email is null or v_email<>v_record.email then raise exception 'EMAIL_MISMATCH'; end if;
  if exists(select 1 from public.free_organization_memberships
      where organization_id=v_record.organization_id and user_id=p_actor)
      then raise exception 'ALREADY_MEMBER'; end if;
  select count(*) into v_occupied from public.free_organization_memberships
    where organization_id=v_record.organization_id and role='employee';
  if v_occupied>=5 then raise exception 'FREE_SEAT_LIMIT'; end if;
  insert into public.free_organization_memberships(organization_id,user_id,display_name,role)
    values(v_record.organization_id,p_actor,v_name,'employee');
  update public.free_organization_invitations set accepted_at=now(),accepted_by=p_actor
    where id=p_invite;
  insert into public.free_organization_audit(organization_id,actor_id,target_id,action)
    values(v_record.organization_id,p_actor,p_actor,'free_joined');
  return v_record.organization_id;
end $$;

create or replace function public.free_org_revoke(p_actor uuid,p_org uuid,p_invite uuid)
returns void language plpgsql set search_path to '' as $$
begin
  perform 1 from public.free_organizations where id=p_org and owner_id=p_actor and active for update;
  if not found then raise exception 'FORBIDDEN'; end if;
  update public.free_organization_invitations set revoked_at=now()
    where id=p_invite and organization_id=p_org and accepted_at is null and revoked_at is null;
  if not found then raise exception 'INVITATION_UNAVAILABLE'; end if;
  insert into public.free_organization_audit(organization_id,actor_id,action)
    values(p_org,p_actor,'free_invite_revoked');
end $$;

create or replace function public.free_org_remove(p_actor uuid,p_org uuid,p_target uuid)
returns void language plpgsql set search_path to '' as $$
begin
  perform 1 from public.free_organizations where id=p_org and owner_id=p_actor and active for update;
  if not found or p_actor=p_target then raise exception 'FORBIDDEN'; end if;
  delete from public.free_organization_memberships
  where organization_id=p_org and user_id=p_target and role='employee';
  if not found then raise exception 'UNKNOWN_EMPLOYEE'; end if;
  insert into public.free_organization_audit(organization_id,actor_id,target_id,action)
    values(p_org,p_actor,p_target,'free_employee_removed');
end $$;

create or replace function public.free_org_rename(p_actor uuid,p_org uuid,p_name text)
returns void language plpgsql set search_path to '' as $$
begin
  if p_name is null or length(btrim(p_name)) not between 2 and 120 then raise exception 'INVALID_NAME';end if;
  update public.free_organizations set name=btrim(p_name)
   where id=p_org and owner_id=p_actor and active;
  if not found then raise exception 'FORBIDDEN';end if;
  insert into public.free_organization_audit(organization_id,actor_id,action)
   values(p_org,p_actor,'free_renamed');
end $$;

revoke all on function public.free_org_create(uuid,text),
  public.free_org_invite(uuid,uuid,text),
  public.free_org_accept(uuid,uuid),
  public.free_org_revoke(uuid,uuid,uuid),
  public.free_org_remove(uuid,uuid,uuid),
  public.free_org_rename(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.free_org_create(uuid,text),
  public.free_org_invite(uuid,uuid,text),
  public.free_org_accept(uuid,uuid),
  public.free_org_revoke(uuid,uuid,uuid),
  public.free_org_remove(uuid,uuid,uuid),
  public.free_org_rename(uuid,uuid,text) to service_role;
