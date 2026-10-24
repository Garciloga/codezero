-- Reconciled #144 candidate. Apply only to reviewed QA, then promote explicitly.
-- Keeps current scheduled departures, reservation accounting and billing RPCs.
do $guard$ begin
 if to_regclass('public.company_departures') is null or to_regclass('public.company_reserved_seats') is null
 or to_regprocedure('public.update_workspace_member(uuid,uuid,uuid,text,uuid,boolean)') is null then
  raise exception 'COMPANY_LIFECYCLE_FOUNDATION_REQUIRED';
 end if;
end $guard$;
-- Capture exact preimages once so QA with an older #144 RPC and current main
-- can both be reverted without guessing their prior function bodies.
create table if not exists codezero_private.company_lifecycle_function_preimages(
 signature text primary key, definition text
);
revoke all on codezero_private.company_lifecycle_function_preimages from public,anon,authenticated,service_role;
do $backup$ declare signature text; begin
 foreach signature in array array[
 'public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)',
 'public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text)',
 'public.company_can_offboard(uuid,uuid,uuid)',
 'public.company_can_invite(uuid,uuid,uuid)',
 'public.company_learning_plan(uuid,uuid)',
 'codezero_private.departure_access_allowed(uuid)',
 'codezero_private.reset_company_reactivation_access()',
 'codezero_private.company_member_access_allowed(uuid,uuid)'
 ] loop
  insert into codezero_private.company_lifecycle_function_preimages values(signature,pg_get_functiondef(to_regprocedure(signature))) on conflict do nothing;
 end loop;
end $backup$;
alter table public.organization_memberships add column if not exists last_activated_at timestamptz;
-- Use only existing, recorded events; never invent historical activation dates.
update public.organization_memberships m set last_activated_at=(
 select max(a.created_at) from public.organization_audit_log a
 where a.organization_id=m.organization_id and a.target_id=m.user_id
 and a.action in ('member_reactivate','invitation_accepted')
) where m.active and m.last_activated_at is null;

create or replace function codezero_private.company_member_access_allowed(p_org uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select not exists(
  select 1 from public.company_departures d
  left join public.organization_memberships m on m.organization_id=d.organization_id and m.user_id=d.target_id
  where d.organization_id=p_org and d.target_id=p_user and d.state in ('scheduled','attention','effective')
  and d.effective_at<=now()
  -- A newly created, backdated departure must still cut access immediately.
  and greatest(d.effective_at,d.created_at)>=coalesce(m.last_activated_at,'-infinity'::timestamptz)
 );
$$;
revoke all on function codezero_private.company_member_access_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function codezero_private.company_member_access_allowed(uuid,uuid) to service_role;

create or replace function codezero_private.reset_company_reactivation_access()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.active and (tg_op='INSERT' or not old.active) then
  new.last_activated_at:=clock_timestamp();
  new.can_brand:=false;
  -- Includes can_offboard and future granular grants; fresh explicit assignments
  -- (for example an accepted invitation's team) happen after this reset.
  delete from public.organization_team_grants where organization_id=new.organization_id and user_id=new.user_id;
  delete from public.organization_team_members where organization_id=new.organization_id and user_id=new.user_id;
 end if;
 return new;
end $$;
revoke all on function codezero_private.reset_company_reactivation_access() from public,anon,authenticated;
grant execute on function codezero_private.reset_company_reactivation_access() to service_role;
drop trigger if exists company_reactivation_access_reset on public.organization_memberships;
create trigger company_reactivation_access_reset before insert or update of active on public.organization_memberships
for each row execute function codezero_private.reset_company_reactivation_access();

-- Existing RLS calls this narrowly scoped definer. It still exposes only the
-- authenticated caller's own boolean, never an arbitrary user's records.
create or replace function codezero_private.departure_access_allowed(p_org uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.company_member_access_allowed(p_org,(select auth.uid()));
$$;
revoke all on function codezero_private.departure_access_allowed(uuid) from public,anon;
grant execute on function codezero_private.departure_access_allowed(uuid) to authenticated;

create or replace function public.change_company_member_state(
 p_org uuid,p_actor uuid,p_target uuid,p_action text,p_reason text,p_manager uuid default null
) returns void language plpgsql security invoker set search_path='' as $$
declare target public.organization_memberships;actor_role text;details jsonb;direct_reports integer;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 select m.role into actor_role from public.organization_memberships m join public.profiles p on p.id=m.user_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and p.deleted_at is null;
 if actor_role is null or actor_role not in ('owner','admin') or not codezero_private.company_member_access_allowed(p_org,p_actor)
 then raise exception 'FORBIDDEN';end if;
 if p_action is null or p_action not in ('offboard','reactivate') or p_reason is null
 or length(trim(p_reason)) not between 3 and 500 or p_reason ~ '[[:cntrl:]]' then raise exception 'INVALID_LIFECYCLE_INPUT';end if;
 select * into target from public.organization_memberships where organization_id=p_org and user_id=p_target for update;
 if target.user_id is null then raise exception 'UNKNOWN_MEMBER';end if;
 if target.role='owner' and actor_role<>'owner' then raise exception 'OWNER_ONLY';end if;
 if (p_action='offboard' and not target.active) or (p_action='reactivate' and target.active) then raise exception 'MEMBER_STATE_CONFLICT';end if;
 if exists(select 1 from public.company_departures where organization_id=p_org and target_id=p_target and state in ('scheduled','attention'))
 then raise exception 'SCHEDULED_DEPARTURE_PENDING';end if;
 if p_action='reactivate' and exists(select 1 from public.company_reserved_seats where organization_id=p_org and target_id=p_target and state in ('reserved','release_pending'))
 then raise exception 'RESERVED_SEAT_RECONCILIATION_REQUIRED';end if;
 if p_manager is not null and (p_manager=p_target or not exists(
  select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_manager and m.active and m.role<>'learner' and p.status='active' and p.deleted_at is null
 )) then raise exception 'INVALID_MANAGER';end if;
 if p_manager is not null and exists(
  with recursive chain(user_id,reports_to,path) as (
   select m.user_id,m.reports_to,array[m.user_id] from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_manager
   union all select m.user_id,m.reports_to,c.path||m.user_id from public.organization_memberships m join chain c on m.user_id=c.reports_to
   where m.organization_id=p_org and not m.user_id=any(c.path)
  ) select 1 from chain where user_id=p_target
 ) then raise exception 'HIERARCHY_CYCLE';end if;
 details:=jsonb_build_object('reason',trim(p_reason),'previous_role',target.role,'previous_manager',target.reports_to,
  'previous_can_brand',target.can_brand,'replacement_manager',p_manager,
  'previous_team_memberships',coalesce((select jsonb_agg(team_id) from public.organization_team_members where organization_id=p_org and user_id=p_target),'[]'::jsonb),
  'previous_team_grants',coalesce((select jsonb_agg(to_jsonb(g)-'organization_id'-'user_id') from public.organization_team_grants g where g.organization_id=p_org and g.user_id=p_target),'[]'::jsonb));
 if p_action='offboard' then
  if target.role='owner' and not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
   where m.organization_id=p_org and m.user_id<>p_target and m.active and m.role='owner' and p.status='active' and p.deleted_at is null)
  then raise exception 'LAST_ACTIVE_OWNER';end if;
  if p_actor=p_target then raise exception 'SELF_CHANGE_FORBIDDEN';end if;
  select count(*) into direct_reports from public.organization_memberships where organization_id=p_org and reports_to=p_target;
  if direct_reports>0 and p_manager is null then raise exception 'REPLACEMENT_MANAGER_REQUIRED';end if;
  if target.role<>'owner' then
   -- Preserve the newer seat/offboarding implementation rather than fork it.
   perform public.offboard_company_member(p_org,p_actor,p_target,p_manager,'other');
  else
   update public.organization_memberships set reports_to=p_manager where organization_id=p_org and reports_to=p_target;
   delete from public.organization_team_grants where organization_id=p_org and user_id=p_target;
   delete from public.organization_team_members where organization_id=p_org and user_id=p_target;
   update public.organization_memberships set can_brand=false where organization_id=p_org and user_id=p_target;
   perform public.update_workspace_member(p_org,p_actor,p_target,target.role,null,false);
  end if;
  details:=details||jsonb_build_object('reassigned_reports',direct_reports);
 else
  if not exists(select 1 from public.profiles where id=p_target and status='active' and deleted_at is null) then raise exception 'MEMBER_PROFILE_INACTIVE';end if;
  if not exists(select 1 from public.organization_contracts where organization_id=p_org and active and valid_until>now()) then raise exception 'NO_ACTIVE_CONTRACT';end if;
  -- An explicit administrative return supersedes pending invitations to the
  -- same verified account; do not leave an older role elevation usable later.
  details:=details||jsonb_build_object('revoked_invitation_ids',coalesce((select jsonb_agg(id) from public.organization_invitations
   where organization_id=p_org and email=codezero_private.company_verified_email(p_target) and accepted_at is null and revoked_at is null),'[]'::jsonb));
  update public.organization_invitations set revoked_at=now() where organization_id=p_org
   and email=codezero_private.company_verified_email(p_target) and accepted_at is null and revoked_at is null;
  -- Capacity trigger is authoritative, includes reservations, and rolls back
  -- invitation revocation plus all access cleanup if the return cannot fit.
  perform public.update_workspace_member(p_org,p_actor,p_target,target.role,p_manager,true);
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 values(p_org,p_actor,p_target,'member_'||p_action,details);
end $$;
revoke all on function public.change_company_member_state(uuid,uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.change_company_member_state(uuid,uuid,uuid,text,text,uuid) to service_role;

create or replace function public.update_workspace_member_details(
 p_org uuid,p_actor uuid,p_target uuid,p_role text,p_reports uuid,p_active boolean,p_job_title text
) returns void language plpgsql security invoker set search_path='' as $$
declare current_active boolean;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin') and p.status='active' and p.deleted_at is null)
 or not codezero_private.company_member_access_allowed(p_org,p_actor) then raise exception 'FORBIDDEN';end if;
 select active into current_active from public.organization_memberships where organization_id=p_org and user_id=p_target for update;
 if not found then raise exception 'UNKNOWN_MEMBER';end if;
 if p_active is distinct from current_active then raise exception 'MEMBER_LIFECYCLE_REQUIRED';end if;
 if length(trim(p_job_title))>120 then raise exception 'INVALID_JOB_TITLE';end if;
 perform public.update_workspace_member(p_org,p_actor,p_target,p_role,p_reports,p_active);
 update public.organization_memberships set job_title=nullif(trim(p_job_title),'') where organization_id=p_org and user_id=p_target;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action) values(p_org,p_actor,p_target,'job_title_updated');
end $$;
revoke all on function public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text) to service_role;

-- Reconciled existing predicate from scheduled-departure migration.
create or replace function public.company_can_offboard(p_org uuid,p_actor uuid,p_target uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and p.deleted_at is null and
 (m.role in ('owner','admin') or (m.role in ('manager','supervisor') and exists(select 1 from public.organization_team_grants g join public.organization_team_members t on t.organization_id=g.organization_id and t.team_id=g.team_id where g.organization_id=p_org and g.user_id=p_actor and g.can_offboard and t.user_id=p_target))))
 and codezero_private.company_member_access_allowed(p_org,p_actor);
$$;

-- Reconciled existing predicate from scheduled-departure migration.
create or replace function public.company_learning_plan(p_actor uuid,p_org uuid) returns text language sql stable security invoker set search_path='' as $$
 select c.plan_name from public.organization_contracts c join public.organization_memberships m on m.organization_id=c.organization_id join public.organizations o on o.id=c.organization_id join public.profiles p on p.id=m.user_id
 where m.user_id=p_actor and m.active and o.active and p.status='active' and p.deleted_at is null and c.active and c.valid_until>now() and (p_org is null or c.organization_id=p_org)
 and codezero_private.company_member_access_allowed(c.organization_id,p_actor)
 order by case c.plan_name when 'enterprise' then 3 when 'pro' then 2 else 1 end desc limit 1;
$$;

-- Reconciled existing predicate from scheduled-departure migration.
create or replace function public.company_can_invite(p_org uuid,p_actor uuid,p_team uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select (exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.deleted_at is null and p.role in ('owner','admin')) or
 exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and p.deleted_at is null and (m.role in ('owner','admin') or exists(select 1 from public.organization_team_grants g where g.organization_id=p_org and g.team_id=p_team and g.user_id=p_actor and g.can_invite)))) and codezero_private.company_member_access_allowed(p_org,p_actor)
$$;

revoke all on function public.company_can_offboard(uuid,uuid,uuid),public.company_can_invite(uuid,uuid,uuid),public.company_learning_plan(uuid,uuid) from public,anon,authenticated;
grant execute on function public.company_can_offboard(uuid,uuid,uuid),public.company_can_invite(uuid,uuid,uuid),public.company_learning_plan(uuid,uuid) to service_role;
