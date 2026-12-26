-- Direct manager is evaluated using latest immutable HR reassignment event.
-- Real reports_to stays mandatory, so an old approver never inherits rights.
-- Verify current reporting line, not merely the initially snapshotted approver.
create or replace function public.leave_advance_approval(
 p_tenant uuid,p_request uuid,p_actor uuid,p_action text,p_reason text,p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.leave_requests%rowtype; s public.leave_approval_steps%rowtype;
 member_role text; member_active boolean; employee_user uuid; existing public.leave_approval_actions%rowtype;
 next_step uuid; new_status text; existing_action public.leave_approval_actions%rowtype;
begin
 if p_tenant is null or p_request is null or p_actor is null or p_idempotency is null
   or p_action not in ('APPROVE','REJECT') then
  raise exception 'LEAVE_APPROVAL_ARGUMENT_INVALID' using errcode='23514';end if;
 select * into r from public.leave_requests
   where id=p_request and tenant_id=p_tenant for update;
 if not found then raise exception 'LEAVE_REQUEST_NOT_FOUND' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||r.employee_id::text,0));

 select * into existing_action from public.leave_approval_actions
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
  if existing_action.request_id<>p_request or existing_action.actor_id<>p_actor
    or existing_action.action<>p_action or coalesce(existing_action.reason,'')<>coalesce(p_reason,'')
  then raise exception 'LEAVE_APPROVAL_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('requestId',p_request,'status',r.status,'replayed',true);
 end if;
 if r.status<>'PENDING_APPROVAL' then raise exception 'LEAVE_REQUEST_NOT_PENDING' using errcode='23514';end if;
 select e.user_id into employee_user from public.tt_employees e
 where e.organization_id=p_tenant and e.id=r.employee_id;
 if employee_user=p_actor then raise exception 'LEAVE_SELF_APPROVAL_FORBIDDEN' using errcode='42501';end if;
 select m.role,m.active into member_role,member_active from public.organization_memberships m
 where m.organization_id=p_tenant and m.user_id=p_actor;
 if not coalesce(member_active,false) then raise exception 'LEAVE_APPROVER_INACTIVE' using errcode='42501';end if;

 select * into s from public.leave_approval_steps
 where tenant_id=p_tenant and request_id=p_request and status='PENDING'
 order by stage_number limit 1 for update;
 if not found then raise exception 'LEAVE_APPROVAL_STAGE_MISSING' using errcode='23514';end if;
 if s.approver_role='DIRECT_MANAGER' then
   if codezero_private.leave_effective_manager(p_tenant,s.id) is distinct from p_actor or
     member_role not in ('owner','admin','manager','supervisor')
   then raise exception 'LEAVE_APPROVER_NOT_ASSIGNED' using errcode='42501';end if;
   if not exists (
     select 1 from public.tt_employees emp
     join public.organization_memberships worker
       on worker.organization_id=emp.organization_id and worker.user_id=emp.user_id
     where emp.organization_id=p_tenant and emp.id=r.employee_id
       and worker.active and worker.reports_to=p_actor
   ) then raise exception 'LEAVE_SUPERVISOR_ASSIGNMENT_CHANGED' using errcode='42501';end if;
 elsif s.approver_role='HR_ADMIN' then
   if member_role not in ('owner','admin') then
     raise exception 'LEAVE_HR_APPROVAL_REQUIRED' using errcode='42501';end if;
 end if;
 if p_action='REJECT' and nullif(btrim(coalesce(p_reason,'')),'') is null then
  raise exception 'LEAVE_REJECTION_REASON_REQUIRED' using errcode='23514';end if;

 if p_action='REJECT' then
  perform public.leave_decide_request(p_tenant,p_request,p_actor,'REJECTED',p_reason,p_idempotency);
  new_status:='REJECTED';
 else
  select id into next_step from public.leave_approval_steps where tenant_id=p_tenant
    and request_id=p_request and stage_number>s.stage_number and status='WAITING'
    order by stage_number limit 1;
  if next_step is null then
    perform public.leave_decide_request(p_tenant,p_request,p_actor,'APPROVED',null,p_idempotency);
    new_status:='APPROVED';
  else
    new_status:='PENDING_APPROVAL';
  end if;
 end if;
 update public.leave_approval_steps set
   status=case when p_action='APPROVE' then 'APPROVED' else 'REJECTED' end,
   decided_by_actor_id=p_actor,decided_at=clock_timestamp()
 where id=s.id;
 if next_step is not null and p_action='APPROVE' then
   update public.leave_approval_steps set status='PENDING' where id=next_step;
 end if;
 insert into public.leave_approval_actions
   (tenant_id,request_id,step_id,idempotency_key,actor_id,action,reason)
 values(p_tenant,p_request,s.id,p_idempotency,p_actor,p_action,p_reason);
 return jsonb_build_object('requestId',p_request,'status',new_status,
   'stage',s.stage_number,'nextStageRequired',next_step is not null);
end $$;

