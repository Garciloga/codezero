-- Multi-stage approvals: default direct manager (membership.reports_to), HR for long leave,
-- HR fallback when no valid manager. All decisions remain transactionally tied to ledger.
alter table public.leave_requests add constraint leave_request_tenant_id_uq unique(tenant_id,id);

create table public.leave_approval_steps (
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 request_id uuid not null,
 stage_number integer not null check(stage_number between 1 and 8),
 approver_role text not null check(approver_role in ('DIRECT_MANAGER','HR_ADMIN')),
 approver_actor_id uuid,
 status text not null check(status in ('WAITING','PENDING','APPROVED','REJECTED','CANCELLED')),
 decided_by_actor_id uuid,
 decided_at timestamptz,
 created_at timestamptz not null default now(),
 unique(tenant_id,request_id,stage_number),
 unique(tenant_id,id),
 foreign key(tenant_id,request_id) references public.leave_requests(tenant_id,id),
 foreign key(tenant_id,approver_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_approval_actor_inbox_idx on public.leave_approval_steps
 (tenant_id,approver_actor_id,status,created_at) where approver_role='DIRECT_MANAGER';
create index leave_approval_hr_inbox_idx on public.leave_approval_steps
 (tenant_id,status,created_at) where approver_role='HR_ADMIN';

create table public.leave_approval_actions (
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 request_id uuid not null,
 step_id uuid not null,
 idempotency_key uuid not null,
 actor_id uuid not null,
 action text not null check(action in ('APPROVE','REJECT')),
 reason text,
 created_at timestamptz not null default now(),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,request_id) references public.leave_requests(tenant_id,id),
 foreign key(tenant_id,step_id) references public.leave_approval_steps(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_approval_actions_request_idx on public.leave_approval_actions
 (tenant_id,request_id,created_at);

do $$
declare tbl text;
begin
 foreach tbl in array array['leave_approval_steps','leave_approval_actions'] loop
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',tbl);
  execute format('grant select on public.%I to service_role',tbl);
 end loop;
end $$;
create trigger leave_approval_actions_immutable before update or delete on public.leave_approval_actions
 for each row execute function codezero_private.leave_immutable();
create trigger leave_approval_actions_no_truncate before truncate on public.leave_approval_actions
 for each statement execute function codezero_private.leave_immutable();

create function codezero_private.leave_step_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'LEAVE_STEP_CANNOT_DELETE' using errcode='55000';end if;
 if row(new.tenant_id,new.request_id,new.stage_number,new.approver_role,new.approver_actor_id,new.created_at)
    is distinct from
    row(old.tenant_id,old.request_id,old.stage_number,old.approver_role,old.approver_actor_id,old.created_at)
 then raise exception 'LEAVE_STEP_ASSIGNMENT_IMMUTABLE' using errcode='55000';end if;
 if not ((old.status='WAITING' and new.status in ('PENDING','CANCELLED'))
   or (old.status='PENDING' and new.status in ('APPROVED','REJECTED','CANCELLED')))
 then raise exception 'LEAVE_STEP_INVALID_TRANSITION' using errcode='23514';end if;
 if new.status in ('APPROVED','REJECTED') and
   (new.decided_by_actor_id is null or new.decided_at is null)
 then raise exception 'LEAVE_STEP_DECISION_AUDIT_REQUIRED' using errcode='23514';end if;
 return new;
end $$;
create trigger leave_step_mutation_guard before update or delete on public.leave_approval_steps
 for each row execute function codezero_private.leave_step_guard();
create trigger leave_step_no_truncate before truncate on public.leave_approval_steps
 for each statement execute function codezero_private.leave_immutable();

-- Approval chain is captured at creation: later supervisor changes cannot rewrite history.
create function codezero_private.leave_plan_approval_steps() returns trigger language plpgsql set search_path='' as $$
declare
 emp_user uuid; manager_user uuid; chain jsonb; cat public.leave_category;
 threshold numeric; normalized_units numeric; unit_type text; hours_per_day numeric;
 need_hr boolean; stage_count integer:=0; next_role text;
begin
 if new.status<>'PENDING_APPROVAL' then return new;end if;
 select e.user_id into emp_user from public.tt_employees e
 where e.organization_id=new.tenant_id and e.id=new.employee_id;
 select p.category,p.policy_config#>'{team_coverage_and_approvals,approval_chain}',
   p.policy_config#>>'{request_constraints,long_leave_threshold_days}',
   p.policy_config#>>'{unit_settings,tracking_unit}',
   p.policy_config#>>'{unit_settings,standard_hours_per_day}'
 into cat,chain,threshold,unit_type,hours_per_day
 from public.time_off_policies p where p.id=new.policy_id and p.tenant_id=new.tenant_id;
 if jsonb_typeof(chain)<>'array' then chain:='["DIRECT_MANAGER","HR_ADMIN_IF_LONG_LEAVE"]'::jsonb;end if;
 if emp_user is not null then
  select boss.user_id into manager_user
  from public.organization_memberships member
  join public.organization_memberships boss
   on boss.organization_id=member.organization_id and boss.user_id=member.reports_to
  where member.organization_id=new.tenant_id and member.user_id=emp_user and member.active
    and boss.active and boss.role in ('manager','supervisor','admin','owner')
    and boss.user_id<>emp_user;
 end if;
 normalized_units:=new.net_deductible_units;
 if unit_type='HOURS' then normalized_units:=normalized_units/greatest(coalesce(hours_per_day,8),0.0001);end if;
 need_hr:=cat in ('SICK_LEAVE_SOCIAL_SECURITY','MATERNITY_PATERNITY')
   or ((chain ? 'HR_ADMIN_IF_LONG_LEAVE') and normalized_units>coalesce(threshold,5));
 if manager_user is not null and chain ? 'DIRECT_MANAGER'
    and cat not in ('SICK_LEAVE_SOCIAL_SECURITY','MATERNITY_PATERNITY') then
  stage_count:=stage_count+1;
  insert into public.leave_approval_steps(tenant_id,request_id,stage_number,approver_role,approver_actor_id,status)
  values(new.tenant_id,new.id,stage_count,'DIRECT_MANAGER',manager_user,'PENDING');
 end if;
 if need_hr or stage_count=0 then
  insert into public.leave_approval_steps(tenant_id,request_id,stage_number,approver_role,status)
  values(new.tenant_id,new.id,stage_count+1,'HR_ADMIN',
    case when stage_count=0 then 'PENDING' else 'WAITING' end);
 end if;
 return new;
end $$;
create trigger leave_plan_approval_steps after insert on public.leave_requests
 for each row execute function codezero_private.leave_plan_approval_steps();

-- Secure, idempotent stage action. Only final stage calls the existing atomic ledger
-- transition function; intermediate approval never consumes days or marks ON_LEAVE.
create function public.leave_advance_approval(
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
   if s.approver_actor_id is distinct from p_actor or
     member_role not in ('owner','admin','manager','supervisor')
   then raise exception 'LEAVE_APPROVER_NOT_ASSIGNED' using errcode='42501';end if;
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
revoke all on function public.leave_advance_approval(uuid,uuid,uuid,text,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_advance_approval(uuid,uuid,uuid,text,text,uuid) to service_role;
-- The previous direct decision RPC is no longer directly accessible through PostgREST.
revoke execute on function public.leave_decide_request(uuid,uuid,uuid,public.leave_request_status,text,uuid)
 from service_role;

-- On pending cancellations, close the remaining steps without forging approvals.
create function codezero_private.leave_cancel_pending_steps() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status='PENDING_APPROVAL' and new.status in ('CANCELLED','REJECTED') then
  update public.leave_approval_steps set status='CANCELLED'
  where tenant_id=new.tenant_id and request_id=new.id and status in ('WAITING','PENDING');
 end if;
 return new;
end $$;
create trigger leave_cancel_pending_steps after update of status on public.leave_requests
 for each row execute function codezero_private.leave_cancel_pending_steps();
