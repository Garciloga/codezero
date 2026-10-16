-- GARCILOGA / HR owned contract only. Draft; do NOT apply to shared QA or production.
-- Identity must independently confirm email, Auth user and organization membership.
-- This function records a verified acknowledgement; it does NOT create users,
-- send invitations, provision memberships, consume licenses or charge customers.
begin;

create function public.hr_acknowledge_verified_identity(
  p_org uuid,
  p_employee uuid,
  p_intent uuid,
  p_identity_invitation uuid,
  p_user uuid,
  p_confirmed_email text
) returns integer
language plpgsql security definer set search_path='' as $$
declare
  v_record public.hr_employee_records%rowtype;
  v_email text;
begin
  if p_org is null or p_employee is null or p_intent is null or p_identity_invitation is null
     or p_user is null or p_confirmed_email is null
  then raise exception 'HR_IDENTITY_INVALID_ACK'; end if;
  v_email := lower(btrim(p_confirmed_email));
  if v_email = '' then raise exception 'HR_IDENTITY_INVALID_ACK'; end if;

  select * into v_record from public.hr_employee_records
    where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;
  if v_record.email <> v_email then raise exception 'HR_IDENTITY_EMAIL_MISMATCH'; end if;
  if not exists (
    select 1 from public.hr_invitation_intents i
    where i.id=p_intent and i.employee_id=p_employee and i.organization_id=p_org
  ) then raise exception 'HR_IDENTITY_INTENT_MISMATCH'; end if;
  -- Read-only Auth identity verification: the referenced user must own the
  -- exact confirmed address, independent of any caller-supplied email string.
  if not exists (
    select 1 from auth.users u where u.id=p_user
      and lower(u.email)=v_email and u.email_confirmed_at is not null
  ) then raise exception 'HR_IDENTITY_UNVERIFIED_EMAIL'; end if;
  if not exists (
    select 1 from public.organization_memberships m
    join public.profiles p on p.id=m.user_id
    join public.organizations o on o.id=m.organization_id
    where m.organization_id=p_org and m.user_id=p_user and m.active
      and p.status='active' and o.active
  ) then raise exception 'HR_IDENTITY_MEMBERSHIP_REQUIRED'; end if;

  -- A verified membership or a matching email cannot establish provenance.
  -- Identity must explicitly bind this precise HR intent to its invitation
  -- with the server-only hr_link_identity_invitation RPC first.
  if not exists (
    select 1 from public.hr_identity_invitation_links link
    where link.intent_id=p_intent and link.organization_id=p_org
      and link.employee_id=p_employee
      and link.identity_invitation_id=p_identity_invitation
  ) then raise exception 'HR_IDENTITY_LINK_REQUIRED'; end if;

  -- A membership alone is not proof that this HR request was accepted.
  -- The trusted Identity adapter must supply its exact accepted invitation ID.
  -- It is only read here: HR never creates or changes Identity invitations.
  if not exists (
    select 1 from public.organization_invitations identity_invitation
    join public.hr_invitation_intents intent on intent.id=p_intent
    where identity_invitation.id=p_identity_invitation
      and identity_invitation.organization_id=p_org
      and identity_invitation.email=v_email
      and identity_invitation.accepted_user_id=p_user
      and identity_invitation.accepted_at is not null
      and identity_invitation.revoked_at is null
      and identity_invitation.accepted_at < identity_invitation.expires_at
      and identity_invitation.accepted_at >= intent.created_at
  ) then raise exception 'HR_IDENTITY_INVITATION_NOT_ACCEPTED'; end if;

  -- Retries of the same verified acknowledgement are idempotent.
  if v_record.status='active' and v_record.invitation_status='accepted'
    and v_record.auth_user_id=p_user
    and exists (
      select 1 from public.hr_employee_events e
      where e.organization_id=p_org and e.employee_id=p_employee
        and e.action='activated' and e.actor_id=p_user
        and e.data->>'identityInvitationId'=p_identity_invitation::text
        and e.data->>'requestId'=p_intent::text
    )
  then return v_record.version; end if;

  if v_record.status<>'pending' or v_record.invitation_status<>'requested'
    or v_record.auth_user_id is not null then
    raise exception 'HR_IDENTITY_STATE_INVALID';
  end if;

  update public.hr_employee_records
    set status='active',invitation_status='accepted',auth_user_id=p_user,
      version=version+1,updated_at=now()
    where organization_id=p_org and id=p_employee;
  insert into public.hr_employee_events
    (organization_id,employee_id,actor_id,action,data,version)
    values(p_org,p_employee,p_user,'activated',
      jsonb_build_object('source','verified_identity_acknowledgement',
        'identityInvitationId',p_identity_invitation,'requestId',p_intent),v_record.version+1);
  return v_record.version+1;
end $$;

-- Only a privileged, trusted Identity-server integration may acknowledge.
-- Ordinary logged-in owners/admins cannot call this RPC.
revoke all on function public.hr_acknowledge_verified_identity(
  uuid,uuid,uuid,uuid,uuid,text
) from public,anon,authenticated;
grant execute on function public.hr_acknowledge_verified_identity(
  uuid,uuid,uuid,uuid,uuid,text
) to service_role;

commit;
