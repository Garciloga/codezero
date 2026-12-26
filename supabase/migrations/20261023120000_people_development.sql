-- Lote 6 · Desarrollo empresarial de personas: hitos de onboarding 30-60-90 confirmados por quien gestiona
-- a la persona, y estado de onboarding por persona y compañía. Additive; revoking a confirmation keeps the row.

create table public.onboarding_milestone_confirmations(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 user_id uuid not null references public.profiles,
 milestone_key text not null check(milestone_key ~ '^d(30|60|90)-[a-z0-9]+(-[a-z0-9]+)*$' and length(milestone_key)<=60),
 note text check(length(note)<=500),
 confirmed_by uuid not null references public.profiles,
 confirmed_at timestamptz not null default now(),
 revoked_at timestamptz,
 revoked_by uuid references public.profiles,
 check(confirmed_by<>user_id),
 check((revoked_at is null)=(revoked_by is null))
);
create unique index onboarding_confirmations_active_uidx on public.onboarding_milestone_confirmations(organization_id,user_id,milestone_key) where revoked_at is null;
create index onboarding_confirmations_user_idx on public.onboarding_milestone_confirmations(user_id,organization_id);
alter table public.onboarding_milestone_confirmations enable row level security;
create policy onboarding_confirmations_own_read on public.onboarding_milestone_confirmations for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.onboarding_milestone_confirmations from anon,authenticated;
grant select on public.onboarding_milestone_confirmations to authenticated;
grant all on public.onboarding_milestone_confirmations to service_role;

-- Confirm (idempotent) or revoke a manual milestone. Only someone who manages the person in this company;
-- never the person themselves. Every change is audited.
create function public.set_onboarding_milestone(p_org uuid,p_actor uuid,p_user uuid,p_key text,p_confirm boolean,p_note text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare changed boolean:=false;
begin
 if p_actor=p_user then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from codezero_private.organization_access where organization_id=p_org and viewer_id=p_actor and target_id=p_user and can_manage) then raise exception 'FORBIDDEN'; end if;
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

-- Onboarding state. With p_user null: every member the actor may see. With p_user = p_actor: the actor's own state.
-- Skill evidence counts only practice done from this company (Lote 4/5 engine). Development plans are optional per environment.
create function public.onboarding_state(p_org uuid,p_actor uuid,p_user uuid default null)
returns table(user_id uuid,display_name text,position_key text,can_manage boolean,confirmed text[],mastered_skills text[],has_plan boolean)
language plpgsql security invoker set search_path='' as $$
#variable_conflict use_column
declare has_plans boolean:=to_regclass('public.learning_development_plans') is not null;
begin
 if p_user is not null and p_user=p_actor then
  if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active) then raise exception 'FORBIDDEN'; end if;
 elsif not exists(select 1 from codezero_private.organization_access where organization_id=p_org and viewer_id=p_actor and (p_user is null or target_id=p_user)) then raise exception 'FORBIDDEN'; end if;
 return query
 with people as (
  select m.user_id,m.display_name,m.learning_position_key,
   coalesce((select bool_or(v.can_manage) from codezero_private.organization_access v where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=m.user_id),false) can_manage
  from public.organization_memberships m
  where m.organization_id=p_org and m.active and (
   (p_user is not null and p_user=p_actor and m.user_id=p_actor)
   or ((p_user is null or m.user_id=p_user) and m.user_id<>p_actor and exists(select 1 from codezero_private.organization_access v where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=m.user_id)))
 )
 select p.user_id,p.display_name,p.learning_position_key,p.can_manage,
  coalesce((select array_agg(c.milestone_key order by c.milestone_key) from public.onboarding_milestone_confirmations c where c.organization_id=p_org and c.user_id=p.user_id and c.revoked_at is null),'{}'),
  coalesce((select array_agg(distinct a.activity_key) from public.activity_attempts a where a.organization_id=p_org and a.user_id=p.user_id and a.activity_key like 'skill-%' and a.correct=a.total),'{}'),
  case when has_plans then public.onboarding_has_plan(p_org,p.user_id) else false end
 from people p;
end $$;

-- Isolated so onboarding_state compiles where learning_development_plans does not exist (QA).
create function public.onboarding_has_plan(p_org uuid,p_user uuid) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare r boolean;
begin
 if to_regclass('public.learning_development_plans') is null then return false; end if;
 execute 'select exists(select 1 from public.learning_development_plans where organization_id=$1 and user_id=$2)' into r using p_org,p_user;
 return r;
end $$;

revoke all on function public.set_onboarding_milestone(uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated;
revoke all on function public.onboarding_state(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.onboarding_has_plan(uuid,uuid) from public,anon,authenticated;
grant execute on function public.set_onboarding_milestone(uuid,uuid,uuid,text,boolean,text) to service_role;
grant execute on function public.onboarding_state(uuid,uuid,uuid) to service_role;
grant execute on function public.onboarding_has_plan(uuid,uuid) to service_role;
