-- Temporary delegation is limited to direct-manager Time Off approval.
-- It never delegates HR/final approval, never changes reports_to or ledger.
create table public.leave_manager_delegations(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 delegator_id uuid not null,
 delegate_id uuid not null,
 created_by_actor_id uuid not null,
 valid_from timestamptz not null,
 valid_until timestamptz not null,
 reason text not null check(length(btrim(reason)) between 10 and 1000),
 idempotency_key uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 check(valid_until>valid_from and valid_until<=valid_from+interval '45 days'),
 check(delegator_id<>delegate_id),
 unique(tenant_id,id),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,delegator_id) references public.organization_memberships(organization_id,user_id),
 foreign key(tenant_id,delegate_id) references public.organization_memberships(organization_id,user_id),
 foreign key(tenant_id,created_by_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_delegations_delegator_idx on public.leave_manager_delegations(tenant_id,delegator_id,valid_until desc);
create index leave_delegations_delegate_idx on public.leave_manager_delegations(tenant_id,delegate_id,valid_until desc);
create index leave_delegations_creator_idx on public.leave_manager_delegations(tenant_id,created_by_actor_id);
alter table public.leave_manager_delegations enable row level security;
revoke all on public.leave_manager_delegations from public,anon,authenticated,service_role;
grant select on public.leave_manager_delegations to service_role;
create trigger leave_delegations_immutable before update or delete on public.leave_manager_delegations
 for each row execute function codezero_private.leave_immutable();
create trigger leave_delegations_no_truncate before truncate on public.leave_manager_delegations
 for each statement execute function codezero_private.leave_immutable();

create table public.leave_manager_delegation_revocations(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 delegation_id uuid not null,
 actor_id uuid not null,
 reason text not null check(length(btrim(reason)) between 10 and 1000),
 idempotency_key uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,delegation_id),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,delegation_id) references public.leave_manager_delegations(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_delegation_revocations_actor_idx
 on public.leave_manager_delegation_revocations(tenant_id,actor_id);
alter table public.leave_manager_delegation_revocations enable row level security;
revoke all on public.leave_manager_delegation_revocations from public,anon,authenticated,service_role;
grant select on public.leave_manager_delegation_revocations to service_role;
create trigger leave_delegation_revocations_immutable before update or delete
 on public.leave_manager_delegation_revocations
 for each row execute function codezero_private.leave_immutable();
create trigger leave_delegation_revocations_no_truncate before truncate on public.leave_manager_delegation_revocations
 for each statement execute function codezero_private.leave_immutable();

create function codezero_private.leave_can_act_for_manager_step(
 t uuid,p_step uuid,actor uuid
) returns boolean language sql stable set search_path='' as $$
 select exists(
  select 1 from public.leave_approval_steps s
  join public.leave_requests r on r.tenant_id=s.tenant_id and r.id=s.request_id
  join public.tt_employees e on e.organization_id=r.tenant_id and e.id=r.employee_id and e.active
  join public.organization_memberships worker on worker.organization_id=e.organization_id
     and worker.user_id=e.user_id and worker.active
  join public.organization_memberships supervisor on supervisor.organization_id=t
     and supervisor.user_id=worker.reports_to and supervisor.active
     and supervisor.role in ('owner','admin','manager','supervisor')
  join public.organization_memberships reviewer on reviewer.organization_id=t
     and reviewer.user_id=actor and reviewer.active
     and reviewer.role in ('owner','admin','manager','supervisor')
  where s.tenant_id=t and s.id=p_step and s.approver_role='DIRECT_MANAGER'
   and worker.reports_to=codezero_private.leave_effective_manager(t,s.id)
   and e.user_id is distinct from actor
   and (
     worker.reports_to=actor
     or exists(
       select 1 from public.leave_manager_delegations del
       where del.tenant_id=t and del.delegator_id=worker.reports_to
        and del.delegate_id=actor and del.valid_from<=clock_timestamp()
        and del.valid_until>clock_timestamp()
        and not exists(select 1 from public.leave_manager_delegation_revocations rev
          where rev.tenant_id=t and rev.delegation_id=del.id)
     )
   )
 )
$$;
revoke all on function codezero_private.leave_can_act_for_manager_step(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;

create function public.leave_create_manager_delegation(
 t uuid,delegator uuid,delegate uuid,actor uuid,
 start_at timestamptz,end_at timestamptz,why text,key_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_role text;actor_active boolean;delegator_role text;delegator_active boolean;
 delegate_role text;delegate_active boolean;found_row public.leave_manager_delegations%rowtype;new_id uuid;
begin
 if t is null or delegator is null or delegate is null or actor is null or key_id is null
  or delegator=delegate or start_at is null or end_at is null
  or end_at<=start_at or end_at>start_at+interval '45 days'
  or start_at<clock_timestamp()-interval '5 minutes'
  or start_at>clock_timestamp()+interval '90 days'
  or why is null or length(btrim(why)) not between 10 and 1000
 then raise exception 'LEAVE_DELEGATION_INVALID' using errcode='23514';end if;
 select role,active into actor_role,actor_active from public.organization_memberships
 where organization_id=t and user_id=actor;
 select role,active into delegator_role,delegator_active from public.organization_memberships
 where organization_id=t and user_id=delegator;
 select role,active into delegate_role,delegate_active from public.organization_memberships
 where organization_id=t and user_id=delegate;
 if not coalesce(actor_active,false) or
  (actor<>delegator and actor_role not in ('owner','admin'))
 then raise exception 'LEAVE_DELEGATION_FORBIDDEN' using errcode='42501';end if;
 if not coalesce(delegator_active,false) or delegator_role not in ('owner','admin','manager','supervisor')
  or not coalesce(delegate_active,false) or delegate_role not in ('owner','admin','manager','supervisor')
 then raise exception 'LEAVE_DELEGATION_TARGET_INVALID' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text||delegator::text,0));
 select * into found_row from public.leave_manager_delegations
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if row(found_row.delegator_id,found_row.delegate_id,found_row.created_by_actor_id,
    found_row.valid_from,found_row.valid_until,found_row.reason)
   is distinct from row(delegator,delegate,actor,start_at,end_at,btrim(why))
  then raise exception 'LEAVE_DELEGATION_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('delegationId',found_row.id,'replayed',true);
 end if;
 if exists(select 1 from public.leave_manager_delegations del
   where del.tenant_id=t and del.delegator_id=delegator
    and del.valid_from<end_at and del.valid_until>start_at
    and not exists(select 1 from public.leave_manager_delegation_revocations r
      where r.tenant_id=t and r.delegation_id=del.id))
 then raise exception 'LEAVE_DELEGATION_OVERLAP' using errcode='23514';end if;
 insert into public.leave_manager_delegations(
 tenant_id,delegator_id,delegate_id,created_by_actor_id,valid_from,valid_until,reason,idempotency_key)
 values(t,delegator,delegate,actor,start_at,end_at,btrim(why),key_id)
 returning id into new_id;
 return jsonb_build_object('delegationId',new_id,'replayed',false);
end $$;
revoke all on function public.leave_create_manager_delegation(uuid,uuid,uuid,uuid,timestamptz,timestamptz,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_create_manager_delegation(uuid,uuid,uuid,uuid,timestamptz,timestamptz,text,uuid)
 to service_role;

create function public.leave_revoke_manager_delegation(
 t uuid,delegation uuid,actor uuid,why text,key_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare del public.leave_manager_delegations%rowtype;actor_role text;actor_active boolean;
 old public.leave_manager_delegation_revocations%rowtype;new_id uuid;
begin
 if t is null or delegation is null or actor is null or key_id is null
 or why is null or length(btrim(why)) not between 10 and 1000
 then raise exception 'LEAVE_DELEGATION_REVOKE_INVALID' using errcode='23514';end if;
 select role,active into actor_role,actor_active from public.organization_memberships
 where organization_id=t and user_id=actor;
 if not coalesce(actor_active,false)
 then raise exception 'LEAVE_DELEGATION_REVOKER_INACTIVE' using errcode='42501';end if;
 select * into del from public.leave_manager_delegations
 where tenant_id=t and id=delegation for update;
 if not found then raise exception 'LEAVE_DELEGATION_NOT_FOUND' using errcode='23514';end if;
 if del.delegator_id<>actor and actor_role not in ('owner','admin')
 then raise exception 'LEAVE_DELEGATION_REVOKE_FORBIDDEN' using errcode='42501';end if;
 select * into old from public.leave_manager_delegation_revocations
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if old.delegation_id<>delegation or old.actor_id<>actor or old.reason<>btrim(why)
  then raise exception 'LEAVE_DELEGATION_REVOKE_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('revocationId',old.id,'replayed',true);
 end if;
 if exists(select 1 from public.leave_manager_delegation_revocations
   where tenant_id=t and delegation_id=delegation)
 then raise exception 'LEAVE_DELEGATION_ALREADY_REVOKED' using errcode='23514';end if;
 insert into public.leave_manager_delegation_revocations(
 tenant_id,delegation_id,actor_id,reason,idempotency_key)
 values(t,delegation,actor,btrim(why),key_id) returning id into new_id;
 return jsonb_build_object('revocationId',new_id,'replayed',false);
end $$;
revoke all on function public.leave_revoke_manager_delegation(uuid,uuid,uuid,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_revoke_manager_delegation(uuid,uuid,uuid,text,uuid)
 to service_role;

create function public.leave_list_manager_delegations(t uuid,actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text;active_role boolean;list jsonb;
begin
 select role,active into role_name,active_role from public.organization_memberships
  where organization_id=t and user_id=actor;
 if not coalesce(active_role,false) or role_name not in ('owner','admin','manager','supervisor')
 then raise exception 'LEAVE_DELEGATION_LIST_FORBIDDEN' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',d.id,'delegatorId',d.delegator_id,'delegateId',d.delegate_id,
   'delegateName',m.display_name,'startsAt',d.valid_from,'endsAt',d.valid_until,
   'revoked',rev.id is not null,'expired',d.valid_until<=clock_timestamp())
   order by d.created_at desc,d.id desc),'[]'::jsonb) into list
 from public.leave_manager_delegations d
 join public.organization_memberships m on m.organization_id=d.tenant_id and m.user_id=d.delegate_id
 left join public.leave_manager_delegation_revocations rev on rev.tenant_id=d.tenant_id
  and rev.delegation_id=d.id
 where d.tenant_id=t and (role_name in ('admin','owner') or
   d.delegator_id=actor or d.delegate_id=actor);
 return list;
end $$;
revoke all on function public.leave_list_manager_delegations(uuid,uuid) from public,anon,authenticated;
grant execute on function public.leave_list_manager_delegations(uuid,uuid) to service_role;

-- Only the currently effective supervisor (or their live unexpired delegate) can act.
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
   if member_role not in ('owner','admin','manager','supervisor') or
     not codezero_private.leave_can_act_for_manager_step(p_tenant,s.id,p_actor)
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

-- Delegated reviewer sees the same pending stage, without rewriting its original manager.
create or replace function public.leave_list_actionable_approval_steps(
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
         and codezero_private.leave_can_act_for_manager_step(t,s.id,a))
   )
   order by s.created_at,s.id limit max_rows
 ) rows;
 return res;
end $$;
