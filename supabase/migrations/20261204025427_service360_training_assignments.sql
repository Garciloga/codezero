begin;

create table public.service360_training_assignments (
  organization_id uuid not null,
  ticket_id uuid not null,
  rubric_version integer not null,
  criterion text not null check (criterion in ('clarity','resolution','protocol')),
  assignee_id uuid not null,
  assigned_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  primary key (organization_id,ticket_id,rubric_version,criterion,assignee_id),
  foreign key (organization_id,ticket_id,rubric_version)
    references public.service360_quality_reviews(organization_id,ticket_id,rubric_version),
  foreign key (organization_id,assignee_id)
    references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index service360_training_assignee_idx on public.service360_training_assignments(organization_id,assignee_id,assigned_at desc);
alter table public.service360_training_assignments enable row level security;
revoke all on public.service360_training_assignments from public, anon, authenticated, service_role;
grant select on public.service360_training_assignments to authenticated;
create policy service360_training_read on public.service360_training_assignments for select to authenticated
  using (codezero_private.service360_can(organization_id,'supervise') or
    (assignee_id = (select auth.uid()) and codezero_private.service360_can(organization_id,'write')));

create function codezero_private.service360_assign_training(p_org uuid,p_ticket uuid,p_criterion text,p_assignee uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then raise insufficient_privilege; end if;
  if not codezero_private.service360_assignment_target(p_org,p_assignee) then return false; end if;
  perform 1 from public.service360_tickets
    where (organization_id,id,assigned_to)=(p_org,p_ticket,p_assignee) for update;
  if not found then return false; end if;
  if not exists(select 1 from public.service360_quality_reviews r
    where (r.organization_id,r.ticket_id,r.rubric_version)=(p_org,p_ticket,1)
      and case p_criterion when 'clarity' then r.clarity when 'resolution' then r.resolution
        when 'protocol' then r.protocol end <= 2) then return false; end if;
  insert into public.service360_training_assignments(organization_id,ticket_id,rubric_version,criterion,assignee_id)
    values(p_org,p_ticket,1,p_criterion,p_assignee) on conflict do nothing;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
      values(p_org,'service360_training_assignments',p_ticket::text,p_ticket,'INSERT',auth.uid(),
        jsonb_build_object('criterion',p_criterion,'assignee',p_assignee));
  end if;
  return true;
end
$$;

create function codezero_private.service360_complete_training(p_org uuid,p_ticket uuid,p_version integer,p_criterion text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if not codezero_private.service360_can(p_org,'write') then raise insufficient_privilege; end if;
  update public.service360_training_assignments set completed_at=clock_timestamp()
    where (organization_id,ticket_id,rubric_version,criterion,assignee_id)=(p_org,p_ticket,p_version,p_criterion,actor)
    and completed_at is null;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
      values(p_org,'service360_training_assignments',p_ticket::text,p_ticket,'UPDATE',actor,
        jsonb_build_object('criterion',p_criterion,'completed',true));
    return true;
  end if;
  return exists(select 1 from public.service360_training_assignments
    where (organization_id,ticket_id,rubric_version,criterion,assignee_id)=(p_org,p_ticket,p_version,p_criterion,actor));
end
$$;

create function public.service360_assign_training(p_org uuid,p_ticket uuid,p_criterion text,p_assignee uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_assign_training(p_org,p_ticket,p_criterion,p_assignee)
$$;
create function public.service360_complete_training(p_org uuid,p_ticket uuid,p_version integer,p_criterion text)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_complete_training(p_org,p_ticket,p_version,p_criterion)
$$;
revoke all on function codezero_private.service360_assign_training(uuid,uuid,text,uuid),public.service360_assign_training(uuid,uuid,text,uuid),
  codezero_private.service360_complete_training(uuid,uuid,integer,text),public.service360_complete_training(uuid,uuid,integer,text)
  from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_assign_training(uuid,uuid,text,uuid),public.service360_assign_training(uuid,uuid,text,uuid),
  codezero_private.service360_complete_training(uuid,uuid,integer,text),public.service360_complete_training(uuid,uuid,integer,text)
  to authenticated;

commit;
