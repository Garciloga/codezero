-- GARCILOGA P0 DRAFT ONLY — DO NOT APPLY TO QA OR PRODUCTION
-- Proposed replacement for public.set_training_position after migration reconciliation.
-- Checked against garciloga-qa's live function signature on 2026-10-27.
-- Before deployment: verify existing caller contracts, grants, RLS and QA tests.
begin;

create or replace function public.set_training_position(
 p_actor uuid, p_user uuid, p_org uuid, p_position text
) returns void
language plpgsql
security invoker
set search_path = ''
as $p0_assignment$
begin
 if p_actor is null or p_user is null or p_position is null
    or not exists (
      select 1 from public.profiles p
       where p.id = p_actor and p.status = 'active' and p.deleted_at is null
    )
    or not exists (
      select 1 from public.learning_job_profiles j
       where j.position_key = p_position
    )
    or not exists (
      select 1 from public.profiles target
       where target.id = p_user
         and target.status = 'active' and target.deleted_at is null
    )
 then
  raise exception 'FORBIDDEN' using errcode='42501';
 end if;

 if p_org is null then
   -- Individual plans keep the ability to choose their own learning position.
   if p_actor is distinct from p_user then
    raise exception 'FORBIDDEN' using errcode='42501';
   end if;
   -- A company learner cannot bypass the assigned position by omitting
   -- p_org. This mirrors the sandbox server-side membership checks.
   if exists (
     select 1 from public.organization_memberships m
      where m.user_id = p_actor and m.active = true
        and (m.role = 'learner' or m.learning_position_key is not null)
   ) then
    raise exception 'COMPANY_POSITION_REQUIRES_ORGANIZATION' using errcode='42501';
   end if;
   update public.profiles
      set learning_position_key = p_position
    where id = p_user and status='active' and deleted_at is null;
 else
   -- Employer-managed roles cannot be changed by the employee, even when
   -- the API is called using service_role. Actor and target MUST differ.
   if p_actor = p_user then
    raise exception 'COMPANY_POSITION_MANAGER_REQUIRED' using errcode='42501';
   end if;
   if not exists (
     select 1
       from public.organization_memberships m
       join public.organizations o on o.id = m.organization_id
       join codezero_private.organization_access v
         on v.organization_id = m.organization_id
        and v.viewer_id = p_actor
        and v.target_id = p_user
      where m.organization_id = p_org
        and m.user_id = p_actor
        and m.active = true
        and o.active = true
        and m.role in ('owner','admin','manager','supervisor')
   ) then
    raise exception 'COMPANY_POSITION_MANAGER_REQUIRED' using errcode='42501';
   end if;
   update public.organization_memberships
      set learning_position_key = p_position
    where organization_id = p_org and user_id = p_user and active = true;
 end if;

 if not found then
  raise exception 'ASSIGNMENT_TARGET_UNAVAILABLE' using errcode='42501';
 end if;
end;
$p0_assignment$;

-- Existing function is SECURITY INVOKER; public roles should not be able
-- to call it directly. Service adapter supplies a trusted p_actor.
revoke all on function public.set_training_position(uuid,uuid,uuid,text)
 from public, anon, authenticated;
grant execute on function public.set_training_position(uuid,uuid,uuid,text)
 to service_role;

commit;
