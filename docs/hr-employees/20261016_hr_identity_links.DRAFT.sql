-- GARCILOGA / HR owned, draft only. Must run AFTER HR records and workflows,
-- BEFORE 20261016_hr_verified_identity.DRAFT.sql in an isolated database.
-- Identity owns its invitation; HR records only its verifiable handoff reference.
begin;

create table public.hr_identity_invitation_links (
  intent_id uuid primary key references public.hr_invitation_intents(id),
  organization_id uuid not null references public.organizations(id),
  employee_id uuid not null,
  identity_invitation_id uuid not null unique references public.organization_invitations(id),
  created_at timestamptz not null default now(),
  unique(organization_id,employee_id,intent_id),
  foreign key (organization_id,employee_id) references public.hr_employee_records(organization_id,id),
  -- Database-enforced identity: no link may pair a tenant/employee
  -- with a different tenant's valid invitation intention.
  foreign key (organization_id,employee_id,intent_id)
    references public.hr_invitation_intents(organization_id,employee_id,id)
);
create index hr_identity_invitation_links_by_org on public.hr_identity_invitation_links(organization_id,employee_id);

-- A privileged INSERT is still subject to the same tenant and email checks:
-- the FK on invitation ID alone cannot prove ownership by organization.
-- This trigger adds defense in depth without altering Identity's table.
create function public.hr_validate_identity_invitation_link() returns trigger
language plpgsql set search_path='' as $$
declare
  v_email text;
  v_intent_created timestamptz;
begin
  select employee.email, intent.created_at into v_email,v_intent_created
  from public.hr_employee_records employee
  join public.hr_invitation_intents intent
    on intent.organization_id=employee.organization_id
      and intent.employee_id=employee.id
  where employee.organization_id=new.organization_id
    and employee.id=new.employee_id and intent.id=new.intent_id;

  -- Let the composite FK reject absent/mismatched intent ownership.
  if not found then return new; end if;
  if not exists (
    select 1 from public.organization_invitations invitation
    where invitation.id=new.identity_invitation_id
      and invitation.organization_id=new.organization_id
      and invitation.email=v_email
      and invitation.revoked_at is null
      and (
        (invitation.accepted_at is null and invitation.expires_at>now())
        or (invitation.accepted_at>=v_intent_created
          and invitation.accepted_at<invitation.expires_at)
      )
  ) then raise exception 'HR_IDENTITY_INVITATION_MISMATCH'; end if;
  return new;
end $$;
revoke all on function public.hr_validate_identity_invitation_link()
  from public,anon,authenticated,service_role;
create trigger hr_identity_invitation_links_validate
  before insert on public.hr_identity_invitation_links
  for each row execute function public.hr_validate_identity_invitation_link();



-- This record is append-only and intentionally private; any correction
-- requires a new operational review, not silent reassignment.
create trigger hr_identity_invitation_links_immutable
  before update or delete on public.hr_identity_invitation_links
  for each row execute function public.hr_deny_historical_mutation();
create trigger hr_identity_invitation_links_no_truncate
  before truncate on public.hr_identity_invitation_links
  for each statement execute function public.hr_deny_historical_mutation();

alter table public.hr_identity_invitation_links enable row level security;
-- Supabase often grants service_role table privileges by default. Deny direct
-- DML even to this integration role; its only permitted write path is the
-- SECURITY DEFINER RPC with employee/intention/Identity validation.
revoke all on public.hr_identity_invitation_links from public,anon,authenticated,service_role;
-- No policies for authenticated users: there is no client-side read/write API.

create function public.hr_link_identity_invitation(
  p_org uuid, p_employee uuid, p_intent uuid, p_identity_invitation uuid
) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  v_intent public.hr_invitation_intents%rowtype;
  v_employee public.hr_employee_records%rowtype;
  v_existing uuid;
begin
  if p_org is null or p_employee is null or p_intent is null or p_identity_invitation is null
  then raise exception 'HR_IDENTITY_LINK_INVALID'; end if;

  -- Serialize with HR invitation state transitions for this employee.
  select * into v_employee from public.hr_employee_records
    where organization_id=p_org and id=p_employee for update;
  if not found then raise exception 'HR_NOT_FOUND'; end if;

  select * into v_intent from public.hr_invitation_intents
    where id=p_intent and organization_id=p_org and employee_id=p_employee;
  if not found then raise exception 'HR_IDENTITY_INTENT_MISMATCH'; end if;

  -- The invitation must originate from Identity for the same tenant/address.
  if not exists (
    select 1 from public.organization_invitations invitation
      where invitation.id=p_identity_invitation
        and invitation.organization_id=p_org
        and invitation.email=v_employee.email
        and invitation.revoked_at is null
        and (
          (invitation.accepted_at is null and invitation.expires_at>now())
          or
          (invitation.accepted_at>=v_intent.created_at
            and invitation.accepted_at<invitation.expires_at)
        )
  ) then raise exception 'HR_IDENTITY_INVITATION_MISMATCH'; end if;

  select identity_invitation_id into v_existing
  from public.hr_identity_invitation_links
    where intent_id=p_intent;

  if found then
    if v_existing=p_identity_invitation then return p_identity_invitation; end if;
    raise exception 'HR_IDENTITY_LINK_CONFLICT';
  end if;

  if v_employee.invitation_status<>'requested' or v_employee.status<>'pending'
  then raise exception 'HR_IDENTITY_STATE_INVALID'; end if;

  insert into public.hr_identity_invitation_links
    (intent_id,organization_id,employee_id,identity_invitation_id)
    values(p_intent,p_org,p_employee,p_identity_invitation);
  return p_identity_invitation;
end $$;

-- Only the trusted Identity server adapter can create a correspondence.
-- Never grant to authenticated users or expose service_role keys in a client.
revoke all on function public.hr_link_identity_invitation(uuid,uuid,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.hr_link_identity_invitation(uuid,uuid,uuid,uuid)
  to service_role;

commit;
