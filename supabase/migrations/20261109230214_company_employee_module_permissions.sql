-- Granular employee permissions for paid-tenant workforce modules.
-- Apply before deploying the API that reads this table; no client can write it.
begin;

create table public.organization_member_module_permissions (
  organization_id uuid not null,
  user_id uuid not null,
  module text not null check (module in ('time_off','time_tracking')),
  can_view boolean not null default true,
  can_edit boolean not null default true,
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (organization_id,user_id,module),
  foreign key (organization_id,user_id)
    references public.organization_memberships(organization_id,user_id) on delete cascade,
  constraint module_edit_requires_view check (can_view or not can_edit)
);
create index organization_module_permissions_user_idx
  on public.organization_member_module_permissions(user_id,organization_id);

create table public.organization_member_permission_audit (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  target_user_id uuid not null references auth.users(id),
  actor_user_id uuid not null references auth.users(id),
  module text not null check (module in ('time_off','time_tracking')),
  previous_view boolean,
  previous_edit boolean,
  new_view boolean not null,
  new_edit boolean not null,
  changed_at timestamptz not null default now(),
  constraint module_audit_edit_requires_view check (new_view or not new_edit)
);
create index organization_module_permission_audit_recent_idx
  on public.organization_member_permission_audit(organization_id,changed_at desc);

alter table public.organization_member_module_permissions enable row level security;
alter table public.organization_member_permission_audit enable row level security;
revoke all on public.organization_member_module_permissions,
  public.organization_member_permission_audit from public,anon,authenticated;
grant select,insert,update,delete on public.organization_member_module_permissions to service_role;
grant select,insert on public.organization_member_permission_audit to service_role;

-- Only a real, currently active owner/admin of THIS company can change
-- a non-admin member's view/edit grants. Invoker runs with service_role, but
-- must still verify the requested actor independently of the HTTP layer.
create or replace function public.set_company_module_permission(
  p_org uuid,p_actor uuid,p_target uuid,p_module text,p_view boolean,p_edit boolean
) returns void language plpgsql security invoker set search_path='' as $$
declare
  v_actor_role text;
  v_target_role text;
  v_old_view boolean;
  v_old_edit boolean;
begin
  if p_org is null or p_actor is null or p_target is null
    or p_module not in ('time_off','time_tracking')
    or p_view is null or p_edit is null or (p_edit and not p_view) then
    raise exception 'INVALID_PERMISSION';
  end if;
  select m.role into v_actor_role
    from public.organization_memberships m
    join public.organizations o on o.id=m.organization_id and o.active
    where m.organization_id=p_org and m.user_id=p_actor and m.active;
  if v_actor_role is null or v_actor_role not in ('owner','admin') then
    raise exception 'FORBIDDEN';
  end if;
  select m.role into v_target_role
    from public.organization_memberships m
    where m.organization_id=p_org and m.user_id=p_target and m.active
    for update;
  if v_target_role is null then
    raise exception 'MEMBER_NOT_FOUND';
  end if;
  if v_target_role in ('owner','admin') then
    raise exception 'PROTECTED_ADMIN_ROLE';
  end if;
  select x.can_view,x.can_edit into v_old_view,v_old_edit
    from public.organization_member_module_permissions x
    where x.organization_id=p_org and x.user_id=p_target and x.module=p_module;
  if v_old_view is not distinct from p_view and v_old_edit is not distinct from p_edit then
    return;
  end if;
  insert into public.organization_member_module_permissions
    (organization_id,user_id,module,can_view,can_edit,updated_by,updated_at)
  values(p_org,p_target,p_module,p_view,p_edit,p_actor,now())
  on conflict(organization_id,user_id,module) do update
    set can_view=excluded.can_view,can_edit=excluded.can_edit,
        updated_by=excluded.updated_by,updated_at=now();
  insert into public.organization_member_permission_audit
    (organization_id,target_user_id,actor_user_id,module,
      previous_view,previous_edit,new_view,new_edit)
  values(p_org,p_target,p_actor,p_module,
      v_old_view,v_old_edit,p_view,p_edit);
end
$$;
revoke all on function public.set_company_module_permission(uuid,uuid,uuid,text,boolean,boolean)
  from public,anon,authenticated;
grant execute on function public.set_company_module_permission(uuid,uuid,uuid,text,boolean,boolean)
  to service_role;
commit;
