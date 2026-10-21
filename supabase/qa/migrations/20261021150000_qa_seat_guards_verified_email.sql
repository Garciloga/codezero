-- garciloga-qa only. The QA seat and invitation guards read auth.users directly while
-- running as SECURITY INVOKER; the app calls them as service_role, which has no
-- privilege on auth.users, so every invitation from the app failed with
-- "permission denied for table users". They now read the verified address through
-- codezero_private.company_verified_email() (SECURITY DEFINER, already granted to
-- service_role), so no role gains access to auth.users.

CREATE OR REPLACE FUNCTION codezero_private.qa_assert_seat_capacity(p_org uuid, p_require_limit boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare lim integer; occupied integer; reserved integer;
begin
  perform 1 from public.organizations where id=p_org for update;
  if not found then raise exception 'ORGANIZATION_UNAVAILABLE'; end if;
  select max_seats into lim from codezero_private.qa_organization_seat_limits
    where organization_id=p_org;
  if lim is null then
    if p_require_limit then raise exception 'SEAT_LIMIT_NOT_CONFIGURED'; end if;
    return;
  end if;
  select count(*) into occupied from public.organization_memberships
    where organization_id=p_org and active;
  select count(*) into reserved from public.organization_invitations i
    where i.organization_id=p_org and i.accepted_at is null and i.revoked_at is null
      and i.expires_at>now()
      and not exists (
        select 1 from public.organization_memberships m
        where m.organization_id=p_org and m.active
          and codezero_private.company_verified_email(m.user_id)=i.email
      );
  if occupied+reserved>lim then
    raise exception 'SEAT_CAPACITY_EXCEEDED';
  end if;
end $function$;

CREATE OR REPLACE FUNCTION codezero_private.qa_invitation_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform codezero_private.qa_assert_seat_capacity(new.organization_id,true);
  -- Expiration is not indexable in a unique predicate: revoke old expired rows explicitly.
  update public.organization_invitations
    set revoked_at=now()
    where organization_id=new.organization_id and email=new.email
      and accepted_at is null and revoked_at is null and expires_at<=now();
  if exists (
    select 1 from public.organization_memberships m
    where m.organization_id=new.organization_id and m.active
      and codezero_private.company_verified_email(m.user_id)=new.email
  ) then raise exception 'ALREADY_MEMBER'; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION codezero_private.qa_invitation_accept_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare verified_mail text;
begin
  if old.accepted_user_id is null and new.accepted_user_id is not null then
    if new.revoked_at is not null or new.expires_at<=now() then
      raise exception 'INVITATION_UNAVAILABLE';
    end if;
    verified_mail := codezero_private.company_verified_email(new.accepted_user_id);
    if verified_mail is distinct from old.email then
      raise exception 'VERIFIED_IDENTITY_MISMATCH';
    end if;
  end if;
  if new.revoked_at is not null and new.accepted_user_id is not null then
    raise exception 'INVITE_ALREADY_ACCEPTED';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.qa_organization_seat_snapshot(p_org uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare lim integer; occupied integer; reserved integer;
begin
  if not exists (select 1 from public.profiles where id=p_actor and status='active')
    or not exists (select 1 from public.organization_memberships
        where organization_id=p_org and user_id=p_actor and active
          and role in ('owner','admin')) then raise exception 'FORBIDDEN'; end if;
  select max_seats into lim from codezero_private.qa_organization_seat_limits
    where organization_id=p_org;
  select count(*) into occupied from public.organization_memberships
    where organization_id=p_org and active;
  select count(*) into reserved from public.organization_invitations i
    where organization_id=p_org and accepted_at is null and revoked_at is null
      and expires_at>now()
      and not exists (
        select 1 from public.organization_memberships m
        where m.organization_id=p_org and m.active
          and codezero_private.company_verified_email(m.user_id)=i.email
      );
  return jsonb_build_object(
    'configured',lim is not null,'capacity',lim,'occupied',occupied,
    'pending',reserved,'available',greatest(coalesce(lim,0)-occupied-reserved,0));
end $function$;

CREATE OR REPLACE FUNCTION public.accept_workspace_invitation(p_invite uuid, p_actor uuid, p_verified_email text, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare invitation public.organization_invitations; v_org uuid; db_email text;
begin
  select organization_id into v_org from public.organization_invitations where id=p_invite;
  if v_org is null then raise exception 'INVITATION_UNAVAILABLE'; end if;
  perform 1 from public.organizations where id=v_org and active for update;
  if not found then raise exception 'ORGANIZATION_UNAVAILABLE'; end if;
  select * into invitation from public.organization_invitations
    where id=p_invite and organization_id=v_org for update;
  if invitation.id is null then raise exception 'INVITATION_UNAVAILABLE'; end if;
  db_email := codezero_private.company_verified_email(p_actor);
  if db_email is distinct from invitation.email
    or lower(btrim(coalesce(p_verified_email,''))) is distinct from invitation.email
  then raise exception 'VERIFIED_IDENTITY_MISMATCH'; end if;
  if invitation.accepted_user_id=p_actor then return invitation.organization_id; end if;
  if invitation.accepted_user_id is not null
    or invitation.revoked_at is not null or invitation.expires_at<=now()
  then raise exception 'INVITATION_UNAVAILABLE'; end if;
  if not exists(select 1 from public.profiles
    where id=p_actor and status='active') then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from public.organization_memberships
      where organization_id=invitation.organization_id
      and user_id=invitation.created_by and active and role in ('owner','admin'))
  then raise exception 'INVITATION_UNAVAILABLE'; end if;
  if exists(select 1 from public.organization_memberships
    where organization_id=invitation.organization_id and user_id=p_actor)
  then raise exception 'ALREADY_MEMBER'; end if;
  insert into public.organization_memberships(
    organization_id,user_id,display_name,role,reports_to,active)
  values(invitation.organization_id,p_actor,p_name,invitation.role,invitation.reports_to,true);
  perform public.rebuild_organization_access(invitation.organization_id);
  update public.organization_invitations
    set accepted_user_id=p_actor,accepted_at=now() where id=p_invite;
  insert into public.organization_audit_log(organization_id,actor_id,target_id,action)
    values(invitation.organization_id,p_actor,p_actor,'invitation_accepted');
  return invitation.organization_id;
end $function$;
