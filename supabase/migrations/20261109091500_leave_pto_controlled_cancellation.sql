-- Requests may be cancelled by the employee or tenant HR admin, but an approved
-- leave that has already started must use a separate payroll-aware correction flow.
create table public.leave_cancellation_actions (
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 request_id uuid not null,
 idempotency_key uuid not null,
 actor_id uuid not null,
 reason text not null,
 cancelled_at timestamptz not null default now(),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,request_id) references public.leave_requests(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_cancellation_request_idx on public.leave_cancellation_actions(tenant_id,request_id,cancelled_at);
alter table public.leave_cancellation_actions enable row level security;
revoke all on public.leave_cancellation_actions from public,anon,authenticated,service_role;
grant select on public.leave_cancellation_actions to service_role;
create trigger leave_cancellation_immutable before update or delete on public.leave_cancellation_actions
 for each row execute function codezero_private.leave_immutable();
create trigger leave_cancellation_no_truncate before truncate on public.leave_cancellation_actions
 for each statement execute function codezero_private.leave_immutable();

create function public.leave_cancel_request(
 p_tenant uuid,p_request uuid,p_actor uuid,p_reason text,p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.leave_requests%rowtype; a public.leave_cancellation_actions%rowtype;
 employee_user uuid; actor_role text; actor_active boolean; local_today date;
 employee_zone text;
begin
 if p_tenant is null or p_request is null or p_actor is null or p_idempotency is null
   or nullif(btrim(coalesce(p_reason,'')),'') is null
 then raise exception 'LEAVE_CANCELLATION_INVALID' using errcode='23514';end if;
 select * into r from public.leave_requests where tenant_id=p_tenant and id=p_request for update;
 if not found then raise exception 'LEAVE_REQUEST_NOT_FOUND' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||r.employee_id::text,0));
 select * into a from public.leave_cancellation_actions
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
  if a.request_id<>p_request or a.actor_id<>p_actor or a.reason<>p_reason
  then raise exception 'LEAVE_CANCELLATION_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('requestId',p_request,'status',r.status,'replayed',true);
 end if;

 select e.user_id,coalesce(e.timezone,b.timezone,o.default_timezone,'UTC')
 into employee_user,employee_zone
 from public.tt_employees e
 left join public.tt_branches b on b.organization_id=e.organization_id and b.id=e.branch_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.organization_id=p_tenant and e.id=r.employee_id;
 select m.role,m.active into actor_role,actor_active from public.organization_memberships m
 where m.organization_id=p_tenant and m.user_id=p_actor;
 if not coalesce(actor_active,false) or
   (p_actor is distinct from employee_user and actor_role not in ('owner','admin'))
 then raise exception 'LEAVE_CANCELLATION_FORBIDDEN' using errcode='42501';end if;
 if r.status not in ('PENDING_APPROVAL','APPROVED')
 then raise exception 'LEAVE_REQUEST_CANNOT_CANCEL' using errcode='23514';end if;
 local_today:=(now() at time zone employee_zone)::date;
 if r.status='APPROVED' and r.start_date<=local_today
 then raise exception 'LEAVE_IN_PROGRESS_NEEDS_PAYROLL_RECONCILIATION' using errcode='23514';end if;

 perform public.leave_decide_request(p_tenant,p_request,p_actor,'CANCELLED',p_reason,p_idempotency);
 insert into public.leave_cancellation_actions
 (tenant_id,request_id,idempotency_key,actor_id,reason)
 values(p_tenant,p_request,p_idempotency,p_actor,p_reason);
 return jsonb_build_object('requestId',p_request,'status','CANCELLED','replayed',false);
end $$;
revoke all on function public.leave_cancel_request(uuid,uuid,uuid,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_cancel_request(uuid,uuid,uuid,text,uuid) to service_role;
