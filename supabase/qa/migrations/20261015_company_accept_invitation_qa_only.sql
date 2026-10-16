-- QA ONLY. Company acceptance is distinct from the earlier academic invitation RPC.
-- Canonical 20261008062034 body adapted without touching the existing academic function.
DO $qa_gate$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations
 WHERE name='qa_company_service_rpcs_isolated_20261015')
 OR to_regprocedure('public.accept_workspace_invitation(uuid,uuid,text,text)') IS NULL
 OR to_regclass('public.organization_team_members') IS NULL
 THEN RAISE EXCEPTION 'QA_COMPANY_ACCEPTANCE_DEPENDENCIES_MISSING' USING ERRCODE='42501';END IF;
 IF to_regprocedure('public.accept_company_invitation(uuid,uuid,text,text)') IS NOT NULL
 THEN RAISE EXCEPTION 'COMPANY_ACCEPTANCE_ALREADY_INSTALLED' USING ERRCODE='22023';END IF;
END $qa_gate$;
CREATE FUNCTION public.accept_company_invitation(p_invite uuid,p_actor uuid,p_verified_email text,p_name text) returns uuid language plpgsql security invoker set search_path='' as $$
declare invitation public.organization_invitations; limit_seats integer;
begin
 perform 1 from public.organizations where id=(select organization_id from public.organization_invitations where id=p_invite) and active for update;if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 select * into invitation from public.organization_invitations where id=p_invite for update;
 if invitation.id is null or p_verified_email is null or invitation.email<>lower(p_verified_email) or not exists(select 1 from public.profiles p where p.id=p_actor and codezero_private.company_verified_email(p.id)=invitation.email and p.status='active') then raise exception 'FORBIDDEN';end if;
 if invitation.accepted_user_id=p_actor then return invitation.organization_id;end if;
 if invitation.accepted_user_id is not null or invitation.revoked_at is not null or invitation.expires_at<=now() or not public.company_can_invite(invitation.organization_id,invitation.created_by,invitation.team_id) then raise exception 'INVITATION_UNAVAILABLE';end if;
 select seat_limit into limit_seats from public.organization_contracts where organization_id=invitation.organization_id and active and valid_until>now();
 if limit_seats is null or public.company_seat_usage(invitation.organization_id)>limit_seats then raise exception 'SEAT_LIMIT';end if;
 if exists(select 1 from public.organization_memberships where organization_id=invitation.organization_id and user_id=p_actor and active) then raise exception 'ALREADY_MEMBER';end if;
 insert into public.organization_memberships(organization_id,user_id,display_name,role,reports_to,active) values(invitation.organization_id,p_actor,p_name,invitation.role,invitation.reports_to,true)
 on conflict(organization_id,user_id) do update set display_name=excluded.display_name,role=excluded.role,reports_to=excluded.reports_to,active=true;
 if invitation.team_id is not null then insert into public.organization_team_members values(invitation.organization_id,invitation.team_id,p_actor) on conflict do nothing;end if;
 perform public.rebuild_organization_access(invitation.organization_id);
 update public.organization_invitations set accepted_user_id=p_actor,accepted_at=now() where id=p_invite;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action) values(invitation.organization_id,p_actor,p_actor,'invitation_accepted');return invitation.organization_id;
end $$;
REVOKE ALL ON FUNCTION public.accept_company_invitation(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.accept_company_invitation(uuid,uuid,text,text) TO service_role;
