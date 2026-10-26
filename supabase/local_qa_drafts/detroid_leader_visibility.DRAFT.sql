-- Candidate only: exercised in disposable PostgreSQL (PGlite), NOT a production migration.
-- Organization owners/admins decide whether their leaders see Detroid attempts of the people they
-- already reach through codezero_private.organization_access:
--   none   (default) leaders see nothing from Detroid;
--   view   leaders read submissions/evidence of their reachable people;
--   review leaders may also review them (still requires can_manage, never self-review).
-- Owners/admins of the organization and platform admins are not affected. Personal (organization_id
-- null) data is never visible to leaders. Existing policies are untouched: the new ones are RESTRICTIVE.
-- Requires: role-training migrations and detroid_academic_evidence.DRAFT.sql (Detroid catalog keys start with 'detroid').
create table codezero_private.organization_detroid_policy (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 leader_access text not null default 'none' check(leader_access in ('none','view','review')),
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);
alter table codezero_private.organization_detroid_policy enable row level security;
revoke all on codezero_private.organization_detroid_policy from public,anon,authenticated;
grant select,insert,update on codezero_private.organization_detroid_policy to service_role;

-- Decision only: 'none' | 'view' | 'review' for viewer→target inside one organization.
create function codezero_private.detroid_leader_access(p_org uuid,p_viewer uuid,p_target uuid) returns text
language sql stable security definer set search_path='' as $$
 select case
  when p_org is null or p_viewer is null then 'none'
  when p_viewer=p_target then 'review'
  when exists(select 1 from public.profiles p where p.id=p_viewer and p.status='active' and p.role in ('owner','admin')) then 'review'
  when exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_viewer and m.active and m.role in ('owner','admin')) then 'review'
  when not exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_viewer and a.target_id=p_target) then 'none'
  else coalesce((select leader_access from codezero_private.organization_detroid_policy where organization_id=p_org),'none') end
$$;
revoke all on function codezero_private.detroid_leader_access(uuid,uuid,uuid) from public,anon;
grant execute on function codezero_private.detroid_leader_access(uuid,uuid,uuid) to authenticated,service_role;

create function codezero_private.is_detroid_activity(p_activity bigint) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.learning_activity_catalog where id=p_activity and content_key like 'detroid%')
$$;
revoke all on function codezero_private.is_detroid_activity(bigint) from public,anon;
grant execute on function codezero_private.is_detroid_activity(bigint) to authenticated,service_role;

create policy detroid_leader_submissions on public.learning_practice_submissions as restrictive for select to authenticated using(
 user_id=(select auth.uid()) or not codezero_private.is_detroid_activity(activity_id)
 or codezero_private.detroid_leader_access(organization_id,(select auth.uid()),user_id) in ('view','review'));
create policy detroid_leader_history on public.learning_evidence_history as restrictive for select to authenticated using(
 user_id=(select auth.uid()) or activity_key not like 'detroid%'
 or codezero_private.detroid_leader_access(organization_id,(select auth.uid()),user_id) in ('view','review'));

-- Review guard: the shared review RPC writes reviewed_by; a Detroid review by someone who is not the
-- organization's owner/admin requires leader_access='review' (can_manage is still checked by the RPC).
create function codezero_private.detroid_review_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.activity_key like 'detroid%' and new.review_source in ('manager','admin') then
  if new.reviewed_by is null or new.reviewed_by=new.user_id then raise exception 'SELF_REVIEW_FORBIDDEN';end if;
  if new.organization_id is not null and codezero_private.detroid_leader_access(new.organization_id,new.reviewed_by,new.user_id)<>'review' then raise exception 'DETROID_REVIEW_NOT_ALLOWED' using errcode='42501';end if;
 end if;
 return new;
end $$;
create trigger detroid_review_guard before insert on public.learning_evidence_history for each row execute function codezero_private.detroid_review_guard();

-- Only owners/admins of that organization (or platform admins) change the policy; every change is audited.
create function public.set_detroid_leader_access(p_actor uuid,p_org uuid,p_access text) returns text
language plpgsql security invoker set search_path='' as $$
declare old text;
begin
 if p_access not in ('none','view','review') then raise exception 'INVALID_ACCESS';end if;
 if not exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and (p.role in ('owner','admin')
  or exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin')))) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select leader_access into old from codezero_private.organization_detroid_policy where organization_id=p_org for update;
 if coalesce(old,'none')=p_access then return p_access;end if;
 insert into codezero_private.organization_detroid_policy(organization_id,leader_access,updated_by,updated_at) values(p_org,p_access,p_actor,now())
 on conflict(organization_id) do update set leader_access=excluded.leader_access,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,null,'detroid_leader_access_changed',jsonb_build_object('from',coalesce(old,'none'),'to',p_access));
 return p_access;
end $$;
create function public.detroid_leader_access_setting(p_org uuid) returns text language sql stable security invoker set search_path='' as $$
 select coalesce((select leader_access from codezero_private.organization_detroid_policy where organization_id=p_org),'none')
$$;
revoke all on function public.set_detroid_leader_access(uuid,uuid,text),public.detroid_leader_access_setting(uuid) from public,anon,authenticated;
grant execute on function public.set_detroid_leader_access(uuid,uuid,text),public.detroid_leader_access_setting(uuid) to service_role;
-- Rollback: drop trigger detroid_review_guard on public.learning_evidence_history; drop policy detroid_leader_history
-- on public.learning_evidence_history; drop policy detroid_leader_submissions on public.learning_practice_submissions;
-- drop the five functions and codezero_private.organization_detroid_policy. Audit rows are kept.
