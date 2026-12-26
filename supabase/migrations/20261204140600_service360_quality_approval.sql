begin;

create table public.service360_quality_approvals (
  organization_id uuid not null,
  ticket_id uuid not null,
  rubric_version integer not null,
  approved_by uuid not null,
  approved_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,ticket_id,rubric_version),
  foreign key (organization_id,ticket_id,rubric_version)
    references public.service360_quality_reviews(organization_id,ticket_id,rubric_version)
);

alter table public.service360_quality_approvals enable row level security;
revoke all on public.service360_quality_approvals from public,anon,authenticated,service_role;
grant select on public.service360_quality_approvals to authenticated;
create policy service360_quality_approval_read on public.service360_quality_approvals for select to authenticated
  using (codezero_private.service360_can(organization_id,'supervise'));

create function codezero_private.service360_approve_quality(p_org uuid,p_ticket uuid,p_rubric integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if not codezero_private.service360_can(p_org,'supervise') then raise insufficient_privilege; end if;
  if not exists(select 1 from public.service360_quality_reviews r
    where (r.organization_id,r.ticket_id,r.rubric_version)=(p_org,p_ticket,p_rubric)
      and r.reviewer_id<>actor) then return false; end if;

  insert into public.service360_quality_approvals(organization_id,ticket_id,rubric_version,approved_by)
    values(p_org,p_ticket,p_rubric,actor) on conflict do nothing;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
      values(p_org,'service360_quality_approvals',p_ticket::text,p_ticket,'INSERT',actor,
        jsonb_build_object('rubric_version',p_rubric));
    return true;
  end if;
  return exists(select 1 from public.service360_quality_approvals a
    where (a.organization_id,a.ticket_id,a.rubric_version,a.approved_by)=(p_org,p_ticket,p_rubric,actor));
end
$$;

create function public.service360_approve_quality(p_org uuid,p_ticket uuid,p_rubric integer)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_approve_quality(p_org,p_ticket,p_rubric)
$$;

revoke all on function codezero_private.service360_approve_quality(uuid,uuid,integer),
  public.service360_approve_quality(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_approve_quality(uuid,uuid,integer),
  public.service360_approve_quality(uuid,uuid,integer) to authenticated;

commit;
