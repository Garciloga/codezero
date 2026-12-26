-- Non-payroll Time Off: immutable, versioned reassignment of *pending* direct-manager review.
-- Preserve original approval steps/actions; no silent approvals and no ledger postings.
create table public.leave_manager_reassignment_events(
 id uuid primary key default gen_random_uuid(),
 event_seq bigint generated always as identity,
 tenant_id uuid not null,
 request_id uuid not null,
 step_id uuid not null,
 from_actor_id uuid,
 to_actor_id uuid not null,
 reassigned_by_actor_id uuid not null,
 reason text not null check(length(btrim(reason)) between 10 and 1000),
 idempotency_key uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,id),
 unique(tenant_id,event_seq),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,request_id) references public.leave_requests(tenant_id,id),
 foreign key(tenant_id,step_id) references public.leave_approval_steps(tenant_id,id),
 foreign key(tenant_id,to_actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(tenant_id,reassigned_by_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_manager_reassignment_step_idx
 on public.leave_manager_reassignment_events(tenant_id,step_id,event_seq desc);
create index leave_manager_reassignment_actor_idx
 on public.leave_manager_reassignment_events(tenant_id,reassigned_by_actor_id);
create index leave_manager_reassignment_request_idx
 on public.leave_manager_reassignment_events(tenant_id,request_id);
alter table public.leave_manager_reassignment_events enable row level security;
revoke all on public.leave_manager_reassignment_events from public,anon,authenticated,service_role;
grant select on public.leave_manager_reassignment_events to service_role;
create trigger leave_manager_reassignment_immutable
 before update or delete on public.leave_manager_reassignment_events
 for each row execute function codezero_private.leave_immutable();
create trigger leave_manager_reassignment_no_truncate
 before truncate on public.leave_manager_reassignment_events
 for each statement execute function codezero_private.leave_immutable();

create function codezero_private.leave_effective_manager(t uuid,step uuid)
returns uuid language sql stable set search_path='' as $$
 select coalesce(
  (select ev.to_actor_id from public.leave_manager_reassignment_events ev
    where ev.tenant_id=t and ev.step_id=step order by ev.event_seq desc limit 1),
  (select s.approver_actor_id from public.leave_approval_steps s
    where s.tenant_id=t and s.id=step and s.approver_role='DIRECT_MANAGER')
 )
$$;
revoke all on function codezero_private.leave_effective_manager(uuid,uuid)
 from public,anon,authenticated,service_role;

create function public.leave_reassign_pending_manager(
 p_tenant uuid,p_request uuid,p_actor uuid,p_reason text,p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare req public.leave_requests%rowtype;step public.leave_approval_steps%rowtype;
 actor_role text;actor_active boolean;employee_user uuid;
 next_manager uuid;prior_manager uuid;target_role text;target_active boolean;
 previous public.leave_manager_reassignment_events%rowtype;new_event uuid;
begin
 if p_tenant is null or p_request is null or p_actor is null or p_idempotency is null
    or p_reason is null or length(btrim(p_reason)) not between 10 and 1000
 then raise exception 'LEAVE_REASSIGN_INVALID_INPUT' using errcode='23514';end if;
 select role,active into actor_role,actor_active from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(actor_active,false) or actor_role not in ('admin','owner')
 then raise exception 'LEAVE_REASSIGN_HR_REQUIRED' using errcode='42501';end if;
 select * into req from public.leave_requests
 where tenant_id=p_tenant and id=p_request for update;
 if not found then raise exception 'LEAVE_REASSIGN_REQUEST_NOT_FOUND' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||req.employee_id::text,0));
 select * into previous from public.leave_manager_reassignment_events
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
  if previous.request_id<>p_request or previous.reassigned_by_actor_id<>p_actor
    or previous.reason<>btrim(p_reason)
  then raise exception 'LEAVE_REASSIGN_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('requestId',p_request,'reassignmentId',previous.id,
    'fromActorId',previous.from_actor_id,'toActorId',previous.to_actor_id,
    'replayed',true,'status',req.status);
 end if;
 if req.status<>'PENDING_APPROVAL'
 then raise exception 'LEAVE_REASSIGN_REQUEST_NOT_PENDING' using errcode='23514';end if;
 select * into step from public.leave_approval_steps
 where tenant_id=p_tenant and request_id=p_request
   and status='PENDING' and approver_role='DIRECT_MANAGER'
 order by stage_number limit 1 for update;
 if not found then raise exception 'LEAVE_REASSIGN_NO_PENDING_MANAGER_STAGE' using errcode='23514';end if;
 select e.user_id into employee_user from public.tt_employees e
 where e.organization_id=p_tenant and e.id=req.employee_id and e.active;
 if employee_user is null then raise exception 'LEAVE_REASSIGN_EMPLOYEE_UNLINKED' using errcode='23514';end if;
 if employee_user=p_actor then raise exception 'LEAVE_REASSIGN_SELF_SERVICE_DENIED' using errcode='42501';end if;
 select worker.reports_to into next_manager from public.organization_memberships worker
 where worker.organization_id=p_tenant and worker.user_id=employee_user and worker.active;
 if next_manager is null or next_manager=employee_user
 then raise exception 'LEAVE_REASSIGN_NO_VALID_MANAGER' using errcode='23514';end if;
 select role,active into target_role,target_active from public.organization_memberships
 where organization_id=p_tenant and user_id=next_manager;
 if not coalesce(target_active,false) or target_role not in ('owner','admin','manager','supervisor')
 then raise exception 'LEAVE_REASSIGN_TARGET_NOT_AUTHORIZED' using errcode='23514';end if;
 prior_manager:=codezero_private.leave_effective_manager(p_tenant,step.id);
 if prior_manager is not distinct from next_manager
 then raise exception 'LEAVE_REASSIGN_ALREADY_CURRENT' using errcode='23514';end if;
 insert into public.leave_manager_reassignment_events(
  tenant_id,request_id,step_id,from_actor_id,to_actor_id,
  reassigned_by_actor_id,reason,idempotency_key)
 values(p_tenant,p_request,step.id,prior_manager,next_manager,p_actor,btrim(p_reason),p_idempotency)
 returning id into new_event;
 return jsonb_build_object('requestId',p_request,'reassignmentId',new_event,
  'fromActorId',prior_manager,'toActorId',next_manager,
  'replayed',false,'status','PENDING_APPROVAL');
end $$;
revoke all on function public.leave_reassign_pending_manager(uuid,uuid,uuid,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_reassign_pending_manager(uuid,uuid,uuid,text,uuid)
 to service_role;

-- Server-only inbox is filtered inside PostgreSQL so an old manager cannot
-- see a pending request after the reporting line changed.
create function public.leave_list_actionable_approval_steps(
 t uuid,a uuid,max_rows integer default 200
) returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text;role_active boolean;res jsonb;
begin
 if t is null or a is null or max_rows is null or max_rows<1 or max_rows>500
 then raise exception 'LEAVE_INBOX_INVALID_ARGUMENTS' using errcode='23514';end if;
 select role,active into role_name,role_active from public.organization_memberships
 where organization_id=t and user_id=a;
 if not coalesce(role_active,false)
   or role_name not in ('admin','owner','manager','supervisor')
 then raise exception 'LEAVE_INBOX_FORBIDDEN' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'stepId',rows.step_id,'requestId',rows.request_id,'stage',rows.stage_number,
  'role',rows.approver_role,'effectiveApproverId',rows.effective_approver
 ) order by rows.created_at,rows.step_id),'[]'::jsonb)
 into res from (
   select s.id step_id,s.request_id,s.stage_number,s.approver_role,s.created_at,
    case when s.approver_role='DIRECT_MANAGER'
     then codezero_private.leave_effective_manager(t,s.id) else null end effective_approver
   from public.leave_approval_steps s
   join public.leave_requests r on r.tenant_id=s.tenant_id and r.id=s.request_id
   join public.tt_employees e on e.organization_id=r.tenant_id and e.id=r.employee_id
   left join public.organization_memberships worker on worker.organization_id=e.organization_id
      and worker.user_id=e.user_id
   where s.tenant_id=t and s.status='PENDING' and r.status='PENDING_APPROVAL'
   and e.user_id is distinct from a
   and (
      (s.approver_role='HR_ADMIN' and role_name in ('admin','owner'))
      or (s.approver_role='DIRECT_MANAGER'
         and codezero_private.leave_effective_manager(t,s.id)=a
         and worker.active and worker.reports_to=a)
   )
   order by s.created_at,s.id limit max_rows
 ) rows;
 return res;
end $$;
revoke all on function public.leave_list_actionable_approval_steps(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.leave_list_actionable_approval_steps(uuid,uuid,integer)
 to service_role;

-- HR-only queue to spot stale pending approver assignments. Current
-- responsibility comes exclusively from the live active organigram.
create function public.leave_list_stale_manager_approval_steps(
 t uuid,a uuid,max_rows integer default 100
) returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text;role_active boolean;res jsonb;
begin
 if t is null or a is null or max_rows is null or max_rows<1 or max_rows>200
 then raise exception 'LEAVE_STALE_INBOX_INVALID_ARGUMENTS' using errcode='23514';end if;
 select role,active into role_name,role_active from public.organization_memberships
 where organization_id=t and user_id=a;
 if not coalesce(role_active,false) or role_name not in ('admin','owner')
 then raise exception 'LEAVE_STALE_INBOX_HR_REQUIRED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
 'requestId',rows.request_id,'stepId',rows.step_id,
 'employeeId',rows.employee_id,'employeeName',rows.employee_name,
 'fromActorId',rows.effective_approver,'currentManagerId',rows.manager_id,
 'canReassign',rows.is_valid) order by rows.created_at,rows.step_id),'[]'::jsonb)
 into res from (
 select s.id step_id,s.request_id,s.created_at,e.id employee_id,
 e.display_name employee_name,worker.reports_to manager_id,
 codezero_private.leave_effective_manager(t,s.id) effective_approver,
 (worker.active and boss.active and boss.role in ('owner','admin','manager','supervisor')
  and e.user_id is not null and worker.reports_to<>e.user_id) is_valid
 from public.leave_approval_steps s
 join public.leave_requests r on r.tenant_id=s.tenant_id and r.id=s.request_id
 join public.tt_employees e on e.organization_id=r.tenant_id and e.id=r.employee_id
 left join public.organization_memberships worker on worker.organization_id=t
   and worker.user_id=e.user_id
 left join public.organization_memberships boss on boss.organization_id=t
   and boss.user_id=worker.reports_to
 where s.tenant_id=t and s.approver_role='DIRECT_MANAGER'
   and s.status='PENDING' and r.status='PENDING_APPROVAL'
   and codezero_private.leave_effective_manager(t,s.id) is distinct from worker.reports_to
 order by s.created_at,s.id limit max_rows
 ) rows;
 return res;
end $$;
revoke all on function public.leave_list_stale_manager_approval_steps(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.leave_list_stale_manager_approval_steps(uuid,uuid,integer)
 to service_role;
