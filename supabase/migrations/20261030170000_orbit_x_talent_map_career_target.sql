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

-- Update the actual job title and the aspirational target atomically, without changing system role.
create or replace function public.set_organization_talent_profile(
  p_org uuid, p_actor uuid, p_target uuid, p_job_title text, p_goal text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  normalized_job text := nullif(btrim(coalesce(p_job_title, '')), '');
  normalized_goal text := nullif(btrim(coalesce(p_goal, '')), '');
  current_job text;
  current_goal text;
begin
  if p_actor = p_target or not exists (
    select 1 from codezero_private.organization_access a
    where a.organization_id = p_org and a.viewer_id = p_actor and a.target_id = p_target and a.can_manage
  ) then raise exception 'FORBIDDEN'; end if;

  if normalized_job is null or length(normalized_job) < 2 or length(normalized_job) > 120
    then raise exception 'INVALID_JOB_TITLE'; end if;
  if normalized_goal is not null and (length(normalized_goal) < 2 or length(normalized_goal) > 120)
    then raise exception 'INVALID_CAREER_TARGET'; end if;

  select job_title,career_target_title into current_job,current_goal
    from public.organization_memberships
    where organization_id = p_org and user_id = p_target and active = true for update;
  if not found then raise exception 'UNKNOWN_MEMBER'; end if;
  if current_job is not distinct from normalized_job and current_goal is not distinct from normalized_goal
    then return false; end if;

  update public.organization_memberships
    set job_title = normalized_job, career_target_title = normalized_goal
    where organization_id = p_org and user_id = p_target and active = true;

  insert into public.organization_audit_log(organization_id, actor_id, target_id, action, metadata)
    values(p_org, p_actor, p_target, 'talent_profile_updated',
      jsonb_build_object('job_title', normalized_job, 'previous_job_title', current_job,
        'career_target', normalized_goal, 'previous_career_target', current_goal));
  return true;
end $$;

revoke all on function public.set_organization_talent_profile(uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.set_organization_talent_profile(uuid,uuid,uuid,text,text) to service_role;

-- Let invited employees arrive with a real job title and an optional career goal.
alter table public.organization_invitations
  add column if not exists career_target_title text;

do $$ begin
  if not exists (
    select 1 from pg_constraint where conname='organization_invitations_career_target_valid'
      and conrelid='public.organization_invitations'::regclass
  ) then
    alter table public.organization_invitations
      add constraint organization_invitations_career_target_valid
      check (career_target_title is null or
        (length(btrim(career_target_title)) between 2 and 120 and career_target_title=btrim(career_target_title)));
  end if;
end $$;

-- Reuse all capacity, role and team-grant checks of the existing company invitation function.
-- This is a single transaction: a failed validation never leaves a half-filled invitation.
create or replace function public.create_company_invitation_with_profile(
  p_org uuid,p_actor uuid,p_email text,p_role text,p_reports uuid,p_team uuid,
  p_job_title text,p_career_goal text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  invitation uuid;
  normalized_job text:=nullif(btrim(coalesce(p_job_title,'')),'');
  normalized_goal text:=nullif(btrim(coalesce(p_career_goal,'')),'');
begin
  if normalized_job is null or length(normalized_job) not between 2 and 120
    then raise exception 'INVALID_JOB_TITLE'; end if;
  if normalized_goal is not null and length(normalized_goal) not between 2 and 120
    then raise exception 'INVALID_CAREER_TARGET'; end if;

  invitation:=public.create_company_invitation(p_org,p_actor,p_email,p_role,p_reports,p_team);
  update public.organization_invitations set job_title=normalized_job,career_target_title=normalized_goal
    where id=invitation and organization_id=p_org and accepted_at is null and revoked_at is null;
  if not found then raise exception 'INVITATION_UNAVAILABLE'; end if;
  insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
    values(p_org,p_actor,'invitation_talent_profile_set',jsonb_build_object('invitation',invitation));
  return invitation;
end $$;

revoke all on function public.create_company_invitation_with_profile(uuid,uuid,text,text,uuid,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.create_company_invitation_with_profile(uuid,uuid,text,text,uuid,uuid,text,text)
  to service_role;

-- Acceptance is still verified by the existing invitation RPC. This trigger only copies
-- the already reviewed fields after that RPC has established the membership.
create or replace function codezero_private.apply_company_invitation_talent_profile()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.accepted_user_id is not null and
    old.accepted_user_id is distinct from new.accepted_user_id then
    update public.organization_memberships
      set job_title=coalesce(nullif(btrim(new.job_title),''),job_title),
          career_target_title=coalesce(new.career_target_title,career_target_title)
      where organization_id=new.organization_id and user_id=new.accepted_user_id and active=true;
  end if;
  return new;
end $$;

drop trigger if exists apply_company_invitation_talent_profile on public.organization_invitations;
create trigger apply_company_invitation_talent_profile
  after update of accepted_user_id on public.organization_invitations
  for each row execute function codezero_private.apply_company_invitation_talent_profile();
