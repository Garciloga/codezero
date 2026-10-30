-- Orbit X Talent Map: a career aspiration is distinct from the employee's actual job and assigned learning curriculum.
alter table public.organization_memberships
  add column if not exists career_target_title text;

do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'organization_memberships_career_target_valid'
      and conrelid = 'public.organization_memberships'::regclass
  ) then
    alter table public.organization_memberships
      add constraint organization_memberships_career_target_valid
      check (career_target_title is null or (length(btrim(career_target_title)) between 2 and 120 and career_target_title = btrim(career_target_title)));
  end if;
end $$;

-- Fail closed: only a manager explicitly authorized to manage the target in this company can change an aspiration.
create or replace function public.set_organization_career_target(
  p_org uuid, p_actor uuid, p_target uuid, p_goal text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  normalized text := nullif(btrim(coalesce(p_goal, '')), '');
  current_goal text;
begin
  if p_actor = p_target or not exists (
    select 1 from codezero_private.organization_access a
    where a.organization_id = p_org and a.viewer_id = p_actor and a.target_id = p_target and a.can_manage
  ) then raise exception 'FORBIDDEN'; end if;

  if normalized is not null and (length(normalized) < 2 or length(normalized) > 120)
    then raise exception 'INVALID_CAREER_TARGET'; end if;

  select career_target_title into current_goal from public.organization_memberships
    where organization_id = p_org and user_id = p_target and active = true for update;
  if not found then raise exception 'UNKNOWN_MEMBER'; end if;
  if current_goal is not distinct from normalized then return false; end if;

  update public.organization_memberships
    set career_target_title = normalized
    where organization_id = p_org and user_id = p_target and active = true;

  insert into public.organization_audit_log(organization_id, actor_id, target_id, action, metadata)
    values(p_org, p_actor, p_target, 'career_target_updated',
      jsonb_build_object('new_target', normalized, 'previous_target', current_goal));
  return true;
end $$;

revoke all on function public.set_organization_career_target(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.set_organization_career_target(uuid,uuid,uuid,text) to service_role;
