-- Cierre · fix found by the role test in QA: in this platform can_manage is only true for company owner/admin,
-- so a team manager or supervisor could see their people but not confirm their onboarding milestones.
-- Additive v2 functions: who may confirm = someone with access to the person (organization_access) whose own
-- membership role is owner, admin, manager or supervisor. The person themselves and peers stay denied.

create function public.onboarding_can_confirm(p_org uuid,p_actor uuid,p_user uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select p_actor<>p_user
  and exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=p_user)
  and exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in('owner','admin','manager','supervisor'));
$$;

create function public.set_onboarding_milestone_v2(p_org uuid,p_actor uuid,p_user uuid,p_key text,p_confirm boolean,p_note text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare changed boolean:=false;
begin
 if not public.onboarding_can_confirm(p_org,p_actor,p_user) then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active) then raise exception 'UNKNOWN_MEMBER'; end if;
 if p_confirm then
  insert into public.onboarding_milestone_confirmations(organization_id,user_id,milestone_key,note,confirmed_by)
  values(p_org,p_user,p_key,nullif(btrim(p_note),''),p_actor) on conflict do nothing;
  get diagnostics changed = row_count;
 else
  update public.onboarding_milestone_confirmations set revoked_at=now(),revoked_by=p_actor
  where organization_id=p_org and user_id=p_user and milestone_key=p_key and revoked_at is null;
  get diagnostics changed = row_count;
 end if;
 if changed then
  insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
  values(p_org,p_actor,p_user,case when p_confirm then 'onboarding_milestone_confirmed' else 'onboarding_milestone_revoked' end,jsonb_build_object('milestone',p_key));
 end if;
 return changed;
end $$;

-- Same as onboarding_state, but can_manage reports whether the actor may confirm milestones (v2 rule).
create function public.onboarding_state_v2(p_org uuid,p_actor uuid,p_user uuid default null)
returns table(user_id uuid,display_name text,position_key text,can_manage boolean,confirmed text[],mastered_skills text[],has_plan boolean)
language sql stable security invoker set search_path='' as $$
 select s.user_id,s.display_name,s.position_key,public.onboarding_can_confirm(p_org,p_actor,s.user_id),s.confirmed,s.mastered_skills,s.has_plan
 from public.onboarding_state(p_org,p_actor,p_user) s;
$$;

revoke all on function public.onboarding_can_confirm(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.set_onboarding_milestone_v2(uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated;
revoke all on function public.onboarding_state_v2(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.onboarding_can_confirm(uuid,uuid,uuid) to service_role;
grant execute on function public.set_onboarding_milestone_v2(uuid,uuid,uuid,text,boolean,text) to service_role;
grant execute on function public.onboarding_state_v2(uuid,uuid,uuid) to service_role;
