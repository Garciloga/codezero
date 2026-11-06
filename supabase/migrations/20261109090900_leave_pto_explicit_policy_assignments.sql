-- Explicit policy assignment: eligibility is never inferred from every active tenant policy.
create table public.employee_time_off_policy_assignments (
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 employee_id uuid not null,
 policy_id uuid not null,
 effective_from date not null,
 effective_to date,
 assigned_by_actor_id uuid not null,
 created_at timestamptz not null default now(),
 constraint leave_assignment_dates check(effective_to is null or effective_to>=effective_from),
 constraint leave_assignment_identity unique(tenant_id,employee_id,policy_id,effective_from),
 constraint leave_assignment_employee_fk foreign key(tenant_id,employee_id)
   references public.tt_employees(organization_id,id),
 constraint leave_assignment_policy_fk foreign key(tenant_id,policy_id)
   references public.time_off_policies(tenant_id,id)
);
create index leave_assignments_employee_date_idx on public.employee_time_off_policy_assignments
 (tenant_id,employee_id,policy_id,effective_from,effective_to);
create index leave_assignments_policy_fk_idx on public.employee_time_off_policy_assignments
 (tenant_id,policy_id);

alter table public.employee_time_off_policy_assignments enable row level security;
revoke all on public.employee_time_off_policy_assignments from public,anon,authenticated;
grant select on public.employee_time_off_policy_assignments to service_role;

-- Track all policy assignment changes as immutable administrative events.
create table public.leave_policy_assignment_events (
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 assignment_id uuid not null references public.employee_time_off_policy_assignments(id),
 action text not null check(action in ('ASSIGNED','ENDED')),
 actor_id uuid not null,
 previous_effective_to date,
 next_effective_to date,
 created_at timestamptz not null default now()
);
create index leave_assignment_event_idx on public.leave_policy_assignment_events
 (tenant_id,assignment_id,created_at);
alter table public.leave_policy_assignment_events enable row level security;
revoke all on public.leave_policy_assignment_events from public,anon,authenticated;
grant select on public.leave_policy_assignment_events to service_role;
create trigger leave_assignment_events_immutable before update or delete on public.leave_policy_assignment_events
 for each row execute function codezero_private.leave_immutable();
create trigger leave_assignment_events_no_truncate before truncate on public.leave_policy_assignment_events
 for each statement execute function codezero_private.leave_immutable();

create function public.leave_assign_policy(p_tenant uuid,p_employee uuid,p_policy uuid,
 p_actor uuid,p_effective date,p_ends date default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare assignment uuid;
begin
 if p_tenant is null or p_employee is null or p_policy is null or p_actor is null
   or p_effective is null or (p_ends is not null and p_ends<p_effective)
 then raise exception 'LEAVE_ASSIGNMENT_INVALID' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended('leave-assignment:'||
   p_tenant::text||p_employee::text||p_policy::text,0));
 perform 1 from public.tt_employees
   where organization_id=p_tenant and id=p_employee and active for key share;
 if not found then raise exception 'LEAVE_EMPLOYEE_NOT_FOUND' using errcode='23514';end if;
 perform 1 from public.time_off_policies
   where tenant_id=p_tenant and id=p_policy and is_active for key share;
 if not found then raise exception 'LEAVE_POLICY_UNAVAILABLE' using errcode='23514';end if;
 if exists(
   select 1 from public.employee_time_off_policy_assignments x
    where x.tenant_id=p_tenant and x.employee_id=p_employee and x.policy_id=p_policy
    and x.effective_from<=coalesce(p_ends,'infinity'::date)
    and coalesce(x.effective_to,'infinity'::date)>=p_effective
 ) then raise exception 'LEAVE_ASSIGNMENT_OVERLAP' using errcode='23514';end if;
 insert into public.employee_time_off_policy_assignments(
  tenant_id,employee_id,policy_id,effective_from,effective_to,assigned_by_actor_id
 ) values(p_tenant,p_employee,p_policy,p_effective,p_ends,p_actor) returning id into assignment;
 insert into public.leave_policy_assignment_events(
  tenant_id,assignment_id,action,actor_id,next_effective_to
 ) values(p_tenant,assignment,'ASSIGNED',p_actor,p_ends);
 return assignment;
end $$;
revoke all on function public.leave_assign_policy(uuid,uuid,uuid,uuid,date,date)
 from public,anon,authenticated;
grant execute on function public.leave_assign_policy(uuid,uuid,uuid,uuid,date,date) to service_role;

create function public.leave_end_policy_assignment(p_tenant uuid,p_assignment uuid,p_actor uuid,p_end date)
returns uuid language plpgsql security definer set search_path='' as $$
declare old_end date; start_day date; employee uuid; policy uuid;
begin
 if p_tenant is null or p_actor is null or p_assignment is null or p_end is null
 then raise exception 'LEAVE_ASSIGNMENT_INVALID' using errcode='23514';end if;
 select employee_id,policy_id,effective_from,effective_to
 into employee,policy,start_day,old_end
 from public.employee_time_off_policy_assignments
 where tenant_id=p_tenant and id=p_assignment;
 if not found then raise exception 'LEAVE_ASSIGNMENT_NOT_FOUND' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended('leave-assignment:'||
   p_tenant::text||employee::text||policy::text,0));
 perform 1 from public.employee_time_off_policy_assignments
 where tenant_id=p_tenant and id=p_assignment for update;
 if p_end<start_day then raise exception 'LEAVE_ASSIGNMENT_END_BEFORE_START' using errcode='23514';end if;
 if old_end is not null and p_end>old_end then raise exception 'LEAVE_ASSIGNMENT_CANNOT_REOPEN' using errcode='23514';end if;
 if old_end is not distinct from p_end then return p_assignment;end if;
 update public.employee_time_off_policy_assignments set effective_to=p_end
 where id=p_assignment and tenant_id=p_tenant;
 insert into public.leave_policy_assignment_events(
   tenant_id,assignment_id,action,actor_id,previous_effective_to,next_effective_to
 ) values(p_tenant,p_assignment,'ENDED',p_actor,old_end,p_end);
 return p_assignment;
end $$;
revoke all on function public.leave_end_policy_assignment(uuid,uuid,uuid,date)
 from public,anon,authenticated;
grant execute on function public.leave_end_policy_assignment(uuid,uuid,uuid,date) to service_role;

-- Server RPC must independently protect submission even if the API forgets assignment checks.
create function codezero_private.leave_verify_assigned_request()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.status in ('PENDING_APPROVAL','APPROVED') and not exists(
  select 1 from public.employee_time_off_policy_assignments x
  where x.tenant_id=new.tenant_id and x.employee_id=new.employee_id
    and x.policy_id=new.policy_id and x.effective_from<=new.start_date
    and (x.effective_to is null or x.effective_to>=new.end_date)
 ) then raise exception 'LEAVE_POLICY_NOT_ASSIGNED' using errcode='23514';end if;
 return new;
end $$;
create trigger leave_request_assignment_guard
 before insert or update of status,start_date,end_date,employee_id,policy_id
 on public.leave_requests for each row
 execute function codezero_private.leave_verify_assigned_request();
