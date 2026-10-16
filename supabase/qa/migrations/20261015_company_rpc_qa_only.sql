-- QA ONLY: install canonical company server RPCs WITHOUT replacing the existing training hierarchy.
DO $qa_guard$
DECLARE n text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
                WHERE name='qa_company_foundation_isolated_20261015')
 OR NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261014021855')
 THEN RAISE EXCEPTION 'COMPANY_QA_ONLY_FOUNDATION_REQUIRED' USING ERRCODE='42501'; END IF;
 FOREACH n IN ARRAY ARRAY['company_seat_usage','company_can_invite','create_company_invitation',
 'configure_company_team','revoke_company_invitation','provision_company_contract',
 'set_company_contract','set_company_brand_permission','claim_company_invitation_email',
 'update_workspace_member_details'] LOOP
  IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace
     WHERE s.nspname='public' AND p.proname=n)
  THEN RAISE EXCEPTION 'COMPANY_RPC_ALREADY_EXISTS: %',n USING ERRCODE='22023'; END IF;
 END LOOP;
 IF to_regprocedure('codezero_private.company_verified_email(uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'COMPANY_QA_PRIVATE_HELPER_ALREADY_EXISTS' USING ERRCODE='22023'; END IF;
END $qa_guard$;

create function codezero_private.company_verified_email(p_user uuid) returns text language sql stable security definer set search_path='' as $$
 select lower(email) from auth.users where id=p_user and email_confirmed_at is not null
$$;
create function public.company_seat_usage(p_org uuid) returns integer language sql stable security invoker set search_path='' as $$
 select (select count(*) from public.organization_memberships where organization_id=p_org and active)::integer+
 (select count(distinct i.email) from public.organization_invitations i where i.organization_id=p_org and i.accepted_at is null and i.revoked_at is null and i.expires_at>now() and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=i.email))::integer
$$;
create function public.company_can_invite(p_org uuid,p_actor uuid,p_team uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.role in ('owner','admin')) or
 exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and (m.role in ('owner','admin') or exists(select 1 from public.organization_team_grants g where g.organization_id=p_org and g.team_id=p_team and g.user_id=p_actor and g.can_invite)))
$$;
create function public.provision_company_contract(p_actor uuid,p_name text,p_owner_email text,p_reference text,p_seats integer,p_plan text,p_until timestamptz) returns uuid language plpgsql security invoker set search_path='' as $$
declare org uuid; responsible uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_reference,0));
 if exists(select 1 from public.organization_contracts where reference=p_reference) then raise exception 'CONTRACT_EXISTS';end if;
 select p.id into responsible from public.profiles p where lower(p.email)=lower(trim(p_owner_email)) and codezero_private.company_verified_email(p.id)=lower(trim(p_owner_email)) and p.status='active';
 if responsible is null or p_until<=now() then raise exception 'INVALID_CONTRACT';end if;
 insert into public.organizations(name) values(trim(p_name)) returning id into org;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by) values(org,trim(p_reference),p_seats,p_plan,p_until,p_actor);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(org,responsible,coalesce(nullif((select full_name from public.profiles where id=responsible),''),'Responsable'),'owner');
 perform public.rebuild_organization_access(org);
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(org,p_actor,'contract_created',jsonb_build_object('reference',p_reference,'seats',p_seats,'responsible',responsible));return org;
end $$;
create function public.set_company_contract(p_actor uuid,p_org uuid,p_reference text,p_seats integer,p_plan text,p_until timestamptz,p_active boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 perform 1 from public.organizations where id=p_org for update;if not found then raise exception 'UNKNOWN_COMPANY';end if;
 if p_seats<public.company_seat_usage(p_org) or p_until<=now() then raise exception 'INVALID_CAPACITY';end if;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by) values(p_org,trim(p_reference),p_seats,p_plan,p_until,p_active,p_actor)
 on conflict(organization_id) do update set reference=excluded.reference,seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,valid_until=excluded.valid_until,active=excluded.active,recorded_by=p_actor,updated_at=now();
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'contract_updated',jsonb_build_object('reference',p_reference,'seats',p_seats,'active',p_active));
end $$;
create function public.create_company_invitation(p_org uuid,p_actor uuid,p_email text,p_role text,p_reports uuid,p_team uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare invitation uuid; limit_seats integer; privileged boolean;
begin
 perform 1 from public.organizations where id=p_org and active for update;if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 if not public.company_can_invite(p_org,p_actor,p_team) then raise exception 'FORBIDDEN';end if;
 privileged=exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin')) or exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin'));
 if not privileged and (p_role<>'learner' or p_reports is not null and not exists(select 1 from codezero_private.organization_access where organization_id=p_org and viewer_id=p_actor and target_id=p_reports)) then raise exception 'FORBIDDEN_ROLE';end if;
 if p_role not in ('admin','manager','supervisor','learner') or length(p_email)>200 or p_email<>lower(trim(p_email)) or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'INVALID_INVITATION';end if;
 if p_team is not null and not exists(select 1 from public.organization_teams where organization_id=p_org and id=p_team) then raise exception 'UNKNOWN_TEAM';end if;
 if p_reports is not null and not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_reports and active and role<>'learner') then raise exception 'INVALID_MANAGER';end if;
 if exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=p_email) then raise exception 'ALREADY_MEMBER';end if;
 select id into invitation from public.organization_invitations where organization_id=p_org and email=p_email and accepted_at is null and revoked_at is null and expires_at>now();
 if invitation is not null then
 if exists(select 1 from public.organization_invitations where id=invitation and role=p_role and reports_to is not distinct from p_reports and team_id is not distinct from p_team) and (privileged or exists(select 1 from public.organization_invitations where id=invitation and created_by=p_actor)) then return invitation;end if;
 raise exception 'INVITATION_EXISTS';end if;
 select seat_limit into limit_seats from public.organization_contracts where organization_id=p_org and active and valid_until>now();
 if limit_seats is null then raise exception 'NO_ACTIVE_CONTRACT';end if;
 if public.company_seat_usage(p_org)>=limit_seats then raise exception 'SEAT_LIMIT';end if;
 insert into public.organization_invitations(organization_id,email,role,reports_to,created_by,team_id) values(p_org,p_email,p_role,p_reports,p_actor,p_team) returning id into invitation;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'invitation_created',jsonb_build_object('invitation',invitation,'team',p_team));return invitation;
end $$;
create function public.configure_company_team(p_org uuid,p_actor uuid,p_team uuid,p_name text,p_user uuid,p_member boolean,p_view boolean,p_invite boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare team uuid:=p_team;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found or not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin') and p.status='active') then raise exception 'FORBIDDEN';end if;
 if team is null then insert into public.organization_teams(organization_id,name) values(p_org,trim(p_name)) returning id into team;
 elsif not exists(select 1 from public.organization_teams where id=team and organization_id=p_org) then raise exception 'UNKNOWN_TEAM';end if;
 if p_user is not null then
 if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active) then raise exception 'UNKNOWN_MEMBER';end if;
 if p_member then insert into public.organization_team_members values(p_org,team,p_user) on conflict do nothing;else delete from public.organization_team_members where organization_id=p_org and team_id=team and user_id=p_user;end if;
 insert into public.organization_team_grants values(p_org,team,p_user,coalesce(p_view,false),coalesce(p_invite,false)) on conflict(organization_id,team_id,user_id) do update set can_view=excluded.can_view,can_invite=excluded.can_invite;
 end if;
 perform public.rebuild_organization_access(p_org);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'team_configured',jsonb_build_object('team',team,'member',p_member,'view',p_view,'invite',p_invite));return team;
end $$;
create function public.revoke_company_invitation(p_org uuid,p_actor uuid,p_invite uuid) returns void language plpgsql security invoker set search_path='' as $$
declare invitation public.organization_invitations;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 select * into invitation from public.organization_invitations where id=p_invite and organization_id=p_org;
 if invitation.id is null or not public.company_can_invite(p_org,p_actor,invitation.team_id) or invitation.accepted_at is not null or (invitation.created_by<>p_actor and not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin')) and not exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin'))) then raise exception 'FORBIDDEN';end if;
 update public.organization_invitations set revoked_at=now() where id=p_invite;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'invitation_revoked',jsonb_build_object('invitation',p_invite));
end $$;
create function public.set_company_brand_permission(p_org uuid,p_actor uuid,p_target uuid,p_enabled boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found or not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin') and p.status='active') then raise exception 'FORBIDDEN';end if;
 update public.organization_memberships set can_brand=p_enabled where organization_id=p_org and user_id=p_target and active;
 if not found then raise exception 'UNKNOWN_MEMBER';end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_target,'brand_permission',jsonb_build_object('enabled',p_enabled));
end $$;
create function public.update_workspace_member_details(p_org uuid,p_actor uuid,p_target uuid,p_role text,p_reports uuid,p_active boolean,p_job_title text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'FORBIDDEN'; end if;
 perform public.update_workspace_member(p_org,p_actor,p_target,p_role,p_reports,p_active);
 update public.organization_memberships set job_title=nullif(trim(p_job_title),'') where organization_id=p_org and user_id=p_target;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action) values(p_org,p_actor,p_target,'job_title_updated');
end $$;
create function public.claim_company_invitation_email(p_invite uuid,p_actor uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare i public.organization_invitations;
begin
 select * into i from public.organization_invitations where id=p_invite for update;
 if i.id is null or not public.company_can_invite(i.organization_id,p_actor,i.team_id) or i.accepted_at is not null or i.revoked_at is not null or i.expires_at<=now() then raise exception 'FORBIDDEN';end if;
 if i.created_by<>p_actor and not exists(select 1 from public.organization_memberships where organization_id=i.organization_id and user_id=p_actor and active and role in ('owner','admin')) and not exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 if i.email_status='queued' or i.email_attempts>=5 or coalesce(i.email_claimed_at,i.email_started_at)>now()-interval '60 seconds' then return false;end if;
 if i.email_started_at is not null and i.email_started_at<now()-interval '23 hours' then return false;end if;
 update public.organization_invitations set email_status='sending',email_started_at=coalesce(email_started_at,now()),email_claimed_at=now(),email_attempts=email_attempts+1 where id=p_invite;return true;
end $$;
REVOKE ALL ON FUNCTION codezero_private.company_verified_email(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION codezero_private.company_verified_email(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.company_seat_usage(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.company_seat_usage(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.company_can_invite(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.company_can_invite(uuid,uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.provision_company_contract(uuid,text,text,text,integer,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.provision_company_contract(uuid,text,text,text,integer,text,timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.set_company_contract(uuid,uuid,text,integer,text,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_company_contract(uuid,uuid,text,integer,text,timestamptz,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.create_company_invitation(uuid,uuid,text,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_company_invitation(uuid,uuid,text,text,uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.configure_company_team(uuid,uuid,uuid,text,uuid,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.configure_company_team(uuid,uuid,uuid,text,uuid,boolean,boolean,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.revoke_company_invitation(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_company_invitation(uuid,uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.set_company_brand_permission(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_company_brand_permission(uuid,uuid,uuid,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.update_workspace_member_details(uuid,uuid,uuid,text,uuid,boolean,text) TO service_role;
REVOKE ALL ON FUNCTION public.claim_company_invitation_email(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_company_invitation_email(uuid,uuid) TO service_role;
