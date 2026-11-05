-- Unlimited internal invitations: external commercial company limits are unchanged.
CREATE OR REPLACE FUNCTION public.create_company_invitation(p_org uuid, p_actor uuid, p_email text, p_role text, p_reports uuid, p_team uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
 if not codezero_private.platform_internal_org(p_org) and public.company_seat_usage(p_org)>=limit_seats then raise exception 'SEAT_LIMIT';end if;
 insert into public.organization_invitations(organization_id,email,role,reports_to,created_by,team_id) values(p_org,p_email,p_role,p_reports,p_actor,p_team) returning id into invitation;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'invitation_created',jsonb_build_object('invitation',invitation,'team',p_team));return invitation;
end $function$;
