-- Garciloga Experience P0 · team peer progress cards. DRAFT only.
-- A peer sees ONLY photo availability and assigned-progress percentage after
-- an administrator or authorized team leader enables sharing for that team.
begin;
alter table public.organization_teams
  add column if not exists peer_progress_visible boolean not null default false,
  add column if not exists peer_progress_changed_by uuid references auth.users(id),
  add column if not exists peer_progress_changed_at timestamptz;

create or replace function public.set_team_peer_progress_visibility(
  p_org uuid,p_team uuid,p_enabled boolean
) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); actor_role text;
begin
 if actor is null or p_enabled is null then raise exception 'FORBIDDEN';end if;
 select m.role into actor_role
 from public.organization_memberships m
 join public.organizations o on o.id=m.organization_id and o.active
 join public.profiles p on p.id=m.user_id and p.status='active' and p.deleted_at is null
 where m.organization_id=p_org and m.user_id=actor and m.active;
 if actor_role is null or not exists(
   select 1 from public.organization_teams t
   where t.organization_id=p_org and t.id=p_team
 ) then raise exception 'FORBIDDEN';end if;
 if not (
   actor_role in ('owner','admin')
   or (actor_role in ('manager','supervisor') and (
     exists(
       select 1 from public.organization_team_grants g
       where g.organization_id=p_org and g.team_id=p_team
         and g.user_id=actor and g.can_view
     )
     or (
       exists(
         select 1 from public.organization_team_members me
         where me.organization_id=p_org and me.team_id=p_team and me.user_id=actor
       )
       and exists(
         select 1 from public.organization_team_members tm
         join public.organization_memberships child
           on child.organization_id=tm.organization_id and child.user_id=tm.user_id
         where tm.organization_id=p_org and tm.team_id=p_team
           and child.active and child.reports_to=actor
       )
     )
   ))
 ) then raise exception 'FORBIDDEN';end if;
 update public.organization_teams
 set peer_progress_visible=p_enabled,peer_progress_changed_by=actor,peer_progress_changed_at=now()
 where organization_id=p_org and id=p_team and peer_progress_visible is distinct from p_enabled;
 if found then
   insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
   values(p_org,actor,'team_peer_progress_visibility',
     jsonb_build_object('team_id',p_team,'enabled',p_enabled));
 end if;
 return p_enabled;
end $$;
revoke all on function public.set_team_peer_progress_visibility(uuid,uuid,boolean) from public,anon;
grant execute on function public.set_team_peer_progress_visibility(uuid,uuid,boolean) to authenticated;

-- Security-definer is deliberate: the returned projection is strictly limited.
-- Do not add names, learning evidence, Prisma nodes, scores or metadata fields.
create or replace function public.team_peer_progress(
  p_org uuid,p_team uuid
) returns table(user_id uuid, progress_percent integer, has_photo boolean)
language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
 if actor is null or not exists (
   select 1 from public.organization_teams t
   join public.organizations o on o.id=t.organization_id and o.active
   join public.organization_team_members tm
     on tm.organization_id=t.organization_id and tm.team_id=t.id and tm.user_id=actor
   join public.organization_memberships m
     on m.organization_id=tm.organization_id and m.user_id=tm.user_id and m.active
   join public.profiles viewer on viewer.id=actor and viewer.status='active' and viewer.deleted_at is null
   where t.organization_id=p_org and t.id=p_team and t.peer_progress_visible
 ) then return;end if;
 return query
 with teammates as (
   select tm.user_id
   from public.organization_team_members tm
   join public.organization_memberships m
     on m.organization_id=tm.organization_id and m.user_id=tm.user_id and m.active
   join public.profiles p
     on p.id=tm.user_id and p.status='active' and p.deleted_at is null
   where tm.organization_id=p_org and tm.team_id=p_team and tm.user_id<>actor
 ),
 assignments as (
   select a.user_id,count(distinct a.activity_key)::integer total
   from public.learning_assignments a
   join teammates t on t.user_id=a.user_id
   where a.organization_id=p_org group by a.user_id
 ),
 completions as (
   select a.user_id,count(distinct a.activity_key)::integer completed
   from public.learning_assignments a
   join teammates t on t.user_id=a.user_id
   join public.learning_evidence e
     on e.organization_id=a.organization_id
     and e.user_id=a.user_id and e.activity_key=a.activity_key
     and e.completed=true
   where a.organization_id=p_org group by a.user_id
 )
 select t.user_id,
   case when coalesce(a.total,0)>0
      then round(coalesce(c.completed,0)*100.0/a.total)::integer
      else null::integer end as progress_percent,
   (p.avatar_version is not null) as has_photo
 from teammates t
 join public.profiles p on p.id=t.user_id
 left join assignments a on a.user_id=t.user_id
 left join completions c on c.user_id=t.user_id
 order by t.user_id;
end $$;
revoke all on function public.team_peer_progress(uuid,uuid) from public,anon;
grant execute on function public.team_peer_progress(uuid,uuid) to authenticated;
commit;
