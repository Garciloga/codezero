-- Overtime requests, configurable approval chains and weekly alerts

-- Configuración organizacional; las tablas son server-only, sin permisos directos del navegador.
create table public.tt_approval_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 overtime_stages text[] not null default array['HR_ADMIN']::text[],
 leave_stages text[],
 weekly_overtime_limit_minutes integer not null default 540 check(weekly_overtime_limit_minutes between 0 and 10080),
 warning_percent integer not null default 80 check(warning_percent between 50 and 99),
 updated_at timestamptz not null default now(),
 check(cardinality(overtime_stages) between 0 and 3),
 check(leave_stages is null or cardinality(leave_stages) between 1 and 3)
);
alter table public.tt_approval_settings enable row level security;
revoke all on public.tt_approval_settings from public,anon,authenticated;
grant select,insert,update on public.tt_approval_settings to service_role;

create table public.tt_overtime_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 employee_id uuid not null,
 requester_actor_id uuid not null,
 work_date_local date not null,
 requested_minutes integer not null check(requested_minutes between 1 and 720),
 reason text not null check(length(btrim(reason)) between 5 and 1500),
 status text not null check(status in ('PENDING','APPROVED','REJECTED')),
 idempotency_key uuid not null,
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 unique(organization_id,id), unique(organization_id,idempotency_key),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,requester_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index tt_ot_requests_employee on public.tt_overtime_requests (organization_id,employee_id,work_date_local);
create index tt_ot_requests_status on public.tt_overtime_requests (organization_id,status,created_at desc);
create table public.tt_overtime_approval_steps (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 request_id uuid not null,
 stage_number integer not null check(stage_number between 1 and 3),
 approver_role text not null check(approver_role in ('DIRECT_MANAGER','HR_ADMIN','NAMED_APPROVER')),
 approver_actor_id uuid,
 status text not null check(status in ('WAITING','PENDING','APPROVED','REJECTED','CANCELLED')),
 decided_by_actor_id uuid, decided_at timestamptz,
 created_at timestamptz not null default now(),
 unique(organization_id,request_id,stage_number),
 foreign key(organization_id,request_id) references public.tt_overtime_requests(organization_id,id),
 foreign key(organization_id,approver_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index tt_ot_steps_inbox on public.tt_overtime_approval_steps(organization_id,status,created_at);
create table public.tt_overtime_approval_actions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 request_id uuid not null,
 step_id uuid not null references public.tt_overtime_approval_steps(id),
 actor_id uuid not null,
 decision text not null check(decision in ('APPROVE','REJECT')),
 reason text,
 idempotency_key uuid not null,
 created_at timestamptz not null default now(),
 unique(organization_id,idempotency_key),
 foreign key(organization_id,request_id) references public.tt_overtime_requests(organization_id,id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index tt_ot_actions_request on public.tt_overtime_approval_actions(organization_id,request_id,created_at);
do $$ declare tbl text; begin
 foreach tbl in array array['tt_overtime_requests','tt_overtime_approval_steps','tt_overtime_approval_actions'] loop
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',tbl);
  execute format('grant select on public.%I to service_role',tbl);
 end loop;
end $$;
create trigger tt_ot_actions_immutable before update or delete on public.tt_overtime_approval_actions
 for each row execute function codezero_private.leave_immutable();

create function codezero_private.tt_validate_approval_stages(t uuid,steps text[],subject uuid default null)
returns boolean language plpgsql stable set search_path='' as $$
declare item text; member_id uuid; role_name text; seen text[]:=array[]::text[];
begin
 if steps is null or cardinality(steps)>3 then return false; end if;
 foreach item in array steps loop
  if item is null or item=any(seen) then return false; end if;
  seen:=array_append(seen,item);
  if item in ('HR_ADMIN','DIRECT_MANAGER') then continue; end if;
  if item !~ '^USER:[0-9a-fA-F-]{36}$' then return false; end if;
  begin member_id:=substring(item from 6)::uuid; exception when invalid_text_representation then return false; end;
  if subject is not null and member_id=subject then return false; end if;
  select m.role into role_name from public.organization_memberships m
   where m.organization_id=t and m.user_id=member_id and m.active
     and m.role in ('owner','admin','manager','supervisor');
  if role_name is null then return false; end if;
  role_name:=null;
 end loop;
 return true;
end $$;
revoke all on function codezero_private.tt_validate_approval_stages(uuid,text[],uuid)
 from public,anon,authenticated,service_role;

create function codezero_private.tt_ot_notify(t uuid,dst uuid,kind text,req uuid,title text)
returns void language plpgsql set search_path='' as $$
begin
 if dst is null or not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=dst and m.active) then return; end if;
 if kind='time_tracking.overtime.todo' and exists(
    select 1 from public.tt_overtime_requests r where r.organization_id=t and r.id=req
      and r.requester_actor_id=dst) then return; end if;
 insert into public.business_ops_notifications(organization_id,recipient_id,kind,resource_type,resource_id,title)
 values(t,dst,kind,'overtime_request',req,title) on conflict do nothing;
end $$;
revoke all on function codezero_private.tt_ot_notify(uuid,uuid,text,uuid,text)
 from public,anon,authenticated,service_role;

create function codezero_private.tt_ot_notify_step(t uuid,req uuid)
returns void language plpgsql set search_path='' as $$
declare s public.tt_overtime_approval_steps%rowtype; dst uuid;
begin
 select * into s from public.tt_overtime_approval_steps
  where organization_id=t and request_id=req and status='PENDING' order by stage_number limit 1;
 if not found then return; end if;
 if s.approver_role='HR_ADMIN' then
  for dst in select m.user_id from public.organization_memberships m
    where m.organization_id=t and m.active and m.role in ('owner','admin')
  loop
    perform codezero_private.tt_ot_notify(t,dst,'time_tracking.overtime.todo',req,'Horas extra pendientes de aprobación');
  end loop;
 else
  perform codezero_private.tt_ot_notify(t,s.approver_actor_id,
   'time_tracking.overtime.todo',req,'Horas extra pendientes de aprobación');
 end if;
end $$;
revoke all on function codezero_private.tt_ot_notify_step(uuid,uuid)
 from public,anon,authenticated,service_role;

create function public.tt_submit_overtime(
 p_org uuid,p_actor uuid,p_employee uuid,p_day date,p_minutes integer,p_reason text,p_key uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg text[]; item text; idx integer:=0; reviewer uuid; manager_id uuid;
 subject_user uuid; request_row public.tt_overtime_requests%rowtype; req uuid; kind text; result_status text;
begin
 if p_org is null or p_actor is null or p_employee is null or p_key is null
  or p_day is null or p_day<current_date-14 or p_day>current_date+90
  or p_minutes not between 1 and 720 or length(btrim(coalesce(p_reason,''))) not between 5 and 1500
 then raise exception 'OVERTIME_REQUEST_INVALID' using errcode='23514'; end if;
 select e.user_id into subject_user from public.tt_employees e
  join public.organization_memberships m on m.organization_id=e.organization_id and m.user_id=e.user_id
  where e.organization_id=p_org and e.id=p_employee and e.active and m.active;
 if subject_user is distinct from p_actor then raise exception 'OVERTIME_EMPLOYEE_FORBIDDEN' using errcode='42501'; end if;
 select * into request_row from public.tt_overtime_requests
  where organization_id=p_org and idempotency_key=p_key;
 if found then
  if row(request_row.requester_actor_id,request_row.employee_id,request_row.work_date_local,request_row.requested_minutes,request_row.reason)
    is distinct from row(p_actor,p_employee,p_day,p_minutes,btrim(p_reason))
  then raise exception 'OVERTIME_IDEMPOTENCY_REUSED' using errcode='23514'; end if;
  return jsonb_build_object('requestId',request_row.id,'status',request_row.status,'replayed',true);
 end if;
 select m.reports_to into manager_id from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=p_actor and m.active;
 select coalesce(s.overtime_stages,array['HR_ADMIN']::text[]) into cfg
  from public.tt_approval_settings s where s.organization_id=p_org;
 if cfg is null then cfg:=array['HR_ADMIN']::text[]; end if;
 if not codezero_private.tt_validate_approval_stages(p_org,cfg,p_actor)
 then raise exception 'OVERTIME_WORKFLOW_INVALID' using errcode='23514';end if;
 result_status:=case when cardinality(cfg)=0 then 'APPROVED' else 'PENDING' end;
 insert into public.tt_overtime_requests(organization_id,employee_id,requester_actor_id,
   work_date_local,requested_minutes,reason,status,idempotency_key,decided_at)
 values(p_org,p_employee,p_actor,p_day,p_minutes,btrim(p_reason),result_status,p_key,
   case when result_status='APPROVED' then now() else null end) returning id into req;
 foreach item in array cfg loop
  idx:=idx+1;
  reviewer:=null;
  kind:=case when item='DIRECT_MANAGER' then 'DIRECT_MANAGER'
    when item='HR_ADMIN' then 'HR_ADMIN' else 'NAMED_APPROVER' end;
  if kind='DIRECT_MANAGER' then
   select m.user_id into reviewer from public.organization_memberships m
    where m.organization_id=p_org and m.user_id=manager_id and m.active
      and m.role in ('owner','admin','manager','supervisor') and m.user_id<>p_actor;
   if reviewer is null then
     raise exception 'OVERTIME_DIRECT_MANAGER_NOT_CONFIGURED' using errcode='23514';
   end if;
  elsif kind='NAMED_APPROVER' then reviewer:=substring(item from 6)::uuid; end if;
  insert into public.tt_overtime_approval_steps(organization_id,request_id,stage_number,
    approver_role,approver_actor_id,status)
   values(p_org,req,idx,kind,reviewer,case when idx=1 then 'PENDING' else 'WAITING' end);
 end loop;
 if result_status='PENDING' then perform codezero_private.tt_ot_notify_step(p_org,req);
 else perform codezero_private.tt_ot_notify(p_org,p_actor,'time_tracking.overtime.approved',req,
  'Tu solicitud de horas extra se autorizó automáticamente'); end if;
 return jsonb_build_object('requestId',req,'status',result_status,'stageCount',cardinality(cfg),'replayed',false);
end $$;

create function public.tt_decide_overtime(
 p_org uuid,p_request uuid,p_actor uuid,p_decision text,p_reason text,p_key uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.tt_overtime_requests%rowtype; step public.tt_overtime_approval_steps%rowtype;
 existing public.tt_overtime_approval_actions%rowtype; member_role text; next_id uuid;
 subject uuid; status_out text;
begin
 if p_org is null or p_request is null or p_actor is null or p_key is null
  or p_decision not in ('APPROVE','REJECT') then
  raise exception 'OVERTIME_DECISION_INVALID' using errcode='23514';end if;
 select * into r from public.tt_overtime_requests
  where organization_id=p_org and id=p_request for update;
 if not found then raise exception 'OVERTIME_NOT_FOUND' using errcode='23514';end if;
 select * into existing from public.tt_overtime_approval_actions
  where organization_id=p_org and idempotency_key=p_key;
 if found then
  if row(existing.request_id,existing.actor_id,existing.decision,coalesce(existing.reason,''))
   is distinct from row(p_request,p_actor,p_decision,coalesce(nullif(btrim(p_reason),''),''))
  then raise exception 'OVERTIME_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('requestId',r.id,'status',r.status,'replayed',true);
 end if;
 if r.status<>'PENDING' then raise exception 'OVERTIME_ALREADY_DECIDED' using errcode='23514';end if;
 select e.user_id into subject from public.tt_employees e
  where e.organization_id=p_org and e.id=r.employee_id;
 if subject=p_actor then raise exception 'OVERTIME_SELF_APPROVAL_FORBIDDEN' using errcode='42501';end if;
 select m.role into member_role from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=p_actor and m.active;
 if member_role not in ('owner','admin','manager','supervisor')
  or member_role is null then raise exception 'OVERTIME_REVIEWER_FORBIDDEN' using errcode='42501';end if;
 select * into step from public.tt_overtime_approval_steps
  where organization_id=p_org and request_id=p_request and status='PENDING'
  order by stage_number limit 1 for update;
 if not found then raise exception 'OVERTIME_STAGE_MISSING' using errcode='23514';end if;
 if step.approver_role='HR_ADMIN' and member_role not in ('owner','admin')
  or step.approver_role='NAMED_APPROVER' and step.approver_actor_id<>p_actor
  or step.approver_role='DIRECT_MANAGER' and
   (step.approver_actor_id<>p_actor or not exists(
    select 1 from public.organization_memberships worker
     where worker.organization_id=p_org and worker.user_id=subject
      and worker.active and worker.reports_to=p_actor))
 then raise exception 'OVERTIME_NOT_ASSIGNED' using errcode='42501';end if;
 if exists(select 1 from public.tt_overtime_approval_actions a
  where a.organization_id=p_org and a.request_id=p_request and a.actor_id=p_actor)
 then raise exception 'OVERTIME_REVIEWER_ALREADY_ACTED' using errcode='42501';end if;
 if p_decision='REJECT' and length(btrim(coalesce(p_reason,'')))<5
 then raise exception 'OVERTIME_REJECTION_REASON_REQUIRED' using errcode='23514';end if;
 if p_decision='APPROVE' then
  select id into next_id from public.tt_overtime_approval_steps
   where organization_id=p_org and request_id=p_request and status='WAITING'
     and stage_number>step.stage_number order by stage_number limit 1;
 end if;
 status_out:=case when p_decision='REJECT' then 'REJECTED'
  when next_id is null then 'APPROVED' else 'PENDING' end;
 update public.tt_overtime_approval_steps set status=case when p_decision='REJECT' then 'REJECTED' else 'APPROVED' end,
  decided_at=clock_timestamp(),decided_by_actor_id=p_actor where id=step.id;
 if next_id is not null then update public.tt_overtime_approval_steps set status='PENDING' where id=next_id;end if;
 update public.tt_overtime_requests set status=status_out,
   decided_at=case when status_out<>'PENDING' then clock_timestamp() else null end
  where id=p_request;
 insert into public.tt_overtime_approval_actions(organization_id,request_id,step_id,actor_id,decision,reason,idempotency_key)
  values(p_org,p_request,step.id,p_actor,p_decision,nullif(btrim(p_reason),''),p_key);
 if status_out='PENDING' then perform codezero_private.tt_ot_notify_step(p_org,p_request);
 else perform codezero_private.tt_ot_notify(p_org,r.requester_actor_id,
   case when status_out='APPROVED' then 'time_tracking.overtime.approved' else 'time_tracking.overtime.rejected' end,
   p_request,case when status_out='APPROVED' then 'Tus horas extra fueron aprobadas' else 'Tu solicitud de horas extra fue rechazada' end);
 end if;
 return jsonb_build_object('requestId',p_request,'status',status_out,'stage',step.stage_number,
  'nextStageRequired',next_id is not null,'replayed',false);
end $$;

create function public.tt_overtime_inbox(t uuid,a uuid,max_rows integer default 150)
returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text;result jsonb;
begin
 select role into role_name from public.organization_memberships
  where organization_id=t and user_id=a and active;
 if role_name not in ('owner','admin','manager','supervisor') or role_name is null
 then raise exception 'OVERTIME_INBOX_FORBIDDEN' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',q.id,'employeeId',q.employee_id,'employeeName',q.display_name,
  'workDate',q.work_date_local,'minutes',q.requested_minutes,'reason',q.reason,
  'stage',q.stage_number,'createdAt',q.created_at) order by q.created_at),'[]'::jsonb)
 into result from (
  select r.id,r.employee_id,e.display_name,r.work_date_local,r.requested_minutes,
    r.reason,s.stage_number,r.created_at
   from public.tt_overtime_requests r
   join public.tt_overtime_approval_steps s on s.organization_id=r.organization_id
      and s.request_id=r.id and s.status='PENDING'
   join public.tt_employees e on e.organization_id=r.organization_id and e.id=r.employee_id
   left join public.organization_memberships worker on worker.organization_id=r.organization_id
      and worker.user_id=e.user_id
   where r.organization_id=t and r.status='PENDING' and e.user_id is distinct from a
    and (
      (s.approver_role='HR_ADMIN' and role_name in ('owner','admin'))
      or (s.approver_role='NAMED_APPROVER' and s.approver_actor_id=a and role_name in ('owner','admin','manager','supervisor'))
      or (s.approver_role='DIRECT_MANAGER' and s.approver_actor_id=a and worker.active and worker.reports_to=a)
    ) order by r.created_at limit greatest(1,least(max_rows,200))
 ) q;
 return result;
end $$;
revoke all on function public.tt_submit_overtime(uuid,uuid,uuid,date,integer,text,uuid),
 public.tt_decide_overtime(uuid,uuid,uuid,text,text,uuid),
 public.tt_overtime_inbox(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.tt_submit_overtime(uuid,uuid,uuid,date,integer,text,uuid),
 public.tt_decide_overtime(uuid,uuid,uuid,text,text,uuid),
 public.tt_overtime_inbox(uuid,uuid,integer) to service_role;

-- Time Off: snapshots configurables de 1 a 3 niveles sin cambiar solicitudes históricas.
alter table public.leave_approval_steps drop constraint if exists leave_approval_steps_approver_role_check;
alter table public.leave_approval_steps add constraint leave_approval_steps_approver_role_check
 check(approver_role in ('DIRECT_MANAGER','HR_ADMIN','NAMED_APPROVER'));
create or replace function codezero_private.leave_plan_approval_steps() returns trigger language plpgsql set search_path='' as $$
declare
 emp_user uuid; manager_user uuid; chain jsonb; cat public.leave_category;
 threshold numeric; normalized_units numeric; unit_type text; hours_per_day numeric;
 need_hr boolean; stage_count integer:=0; next_role text;
 custom_stages text[]; stage_item text; stage_actor uuid; stage_role text;
begin
 if new.status<>'PENDING_APPROVAL' then return new;end if;
 select leave_stages into custom_stages from public.tt_approval_settings where organization_id=new.tenant_id;
 if custom_stages is not null then
  select e.user_id into emp_user from public.tt_employees e
   where e.organization_id=new.tenant_id and e.id=new.employee_id;
  if not codezero_private.tt_validate_approval_stages(new.tenant_id,custom_stages,emp_user)
  then raise exception 'LEAVE_WORKFLOW_INVALID' using errcode='23514';end if;
  select m.reports_to into manager_user from public.organization_memberships m
    where m.organization_id=new.tenant_id and m.user_id=emp_user and m.active;
  foreach stage_item in array custom_stages loop
   stage_count:=stage_count+1; stage_actor:=null;
   stage_role:=case when stage_item='DIRECT_MANAGER' then 'DIRECT_MANAGER'
    when stage_item='HR_ADMIN' then 'HR_ADMIN' else 'NAMED_APPROVER' end;
   if stage_role='DIRECT_MANAGER' then
    select m.user_id into stage_actor from public.organization_memberships m
    where m.organization_id=new.tenant_id and m.user_id=manager_user
      and m.active and m.role in ('owner','admin','manager','supervisor')
      and m.user_id<>emp_user;
    if stage_actor is null then
      raise exception 'LEAVE_DIRECT_MANAGER_NOT_CONFIGURED' using errcode='23514';end if;
   elsif stage_role='NAMED_APPROVER' then stage_actor:=substring(stage_item from 6)::uuid;end if;
   insert into public.leave_approval_steps(tenant_id,request_id,stage_number,approver_role,approver_actor_id,status)
    values(new.tenant_id,new.id,stage_count,stage_role,stage_actor,
    case when stage_count=1 then 'PENDING' else 'WAITING' end);
  end loop;
  return new;
 end if;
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
 elsif s.approver_role='NAMED_APPROVER' then
   if s.approver_actor_id is distinct from p_actor or
     member_role not in ('owner','admin','manager','supervisor') then
    raise exception 'LEAVE_APPROVER_NOT_ASSIGNED' using errcode='42501';end if;
 elsif s.approver_role='HR_ADMIN' then
   if member_role not in ('owner','admin') then
     raise exception 'LEAVE_HR_APPROVAL_REQUIRED' using errcode='42501';end if;
 end if;
 if exists(select 1 from public.leave_approval_actions previous
    where previous.tenant_id=p_tenant and previous.request_id=p_request
      and previous.actor_id=p_actor)
  then raise exception 'LEAVE_REVIEWER_ALREADY_ACTED' using errcode='42501';end if;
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
     then codezero_private.leave_effective_manager(t,s.id)
      when s.approver_role='NAMED_APPROVER' then s.approver_actor_id else null end effective_approver
   from public.leave_approval_steps s
   join public.leave_requests r on r.tenant_id=s.tenant_id and r.id=s.request_id
   join public.tt_employees e on e.organization_id=r.tenant_id and e.id=r.employee_id
   left join public.organization_memberships worker on worker.organization_id=e.organization_id
      and worker.user_id=e.user_id
   where s.tenant_id=t and s.status='PENDING' and r.status='PENDING_APPROVAL'
   and e.user_id is distinct from a
   and (
      (s.approver_role='NAMED_APPROVER' and s.approver_actor_id=a)
       or (s.approver_role='HR_ADMIN' and role_name in ('admin','owner'))
      or (s.approver_role='DIRECT_MANAGER'
         and codezero_private.leave_can_act_for_manager_step(t,s.id,a))
   )
   order by s.created_at,s.id limit max_rows
 ) rows;
 return res;
end $$;
create or replace function codezero_private.leave_notification_on_approval_action()
 returns trigger language plpgsql security definer set search_path='' as $$
declare worker_id uuid; req public.leave_requests%rowtype;
 next_step public.leave_approval_steps%rowtype; dst uuid; actor_role text;
begin
 select * into req from public.leave_requests where tenant_id=new.tenant_id and id=new.request_id;
 if not found then return new;end if;
 select e.user_id into worker_id from public.tt_employees e
 where e.organization_id=new.tenant_id and e.id=req.employee_id;
 if req.status='APPROVED' then
  perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
   'leave.approved',new.request_id,'Tu solicitud de ausencia fue aprobada');
 elsif req.status='REJECTED' then
  perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
   'leave.rejected',new.request_id,'Tu solicitud de ausencia fue rechazada');
 else
  perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
   'leave.reviewed',new.request_id,'Tu solicitud avanzó a otra etapa de revisión');
 end if;
 if req.status='PENDING_APPROVAL' then
  select * into next_step from public.leave_approval_steps s
   where s.tenant_id=new.tenant_id and s.request_id=new.request_id
     and s.status='PENDING' order by s.stage_number limit 1;
  if found then
   if next_step.approver_role='DIRECT_MANAGER' then
    dst:=codezero_private.leave_effective_manager(new.tenant_id,next_step.id);
    perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,'leave.todo',
      new.request_id,'Tienes una solicitud de ausencia por revisar');
   elsif next_step.approver_role='NAMED_APPROVER' then
    perform codezero_private.leave_enqueue_notice(new.tenant_id,next_step.approver_actor_id,
      'leave.todo',new.request_id,'Tienes una solicitud de ausencia por revisar');
   else
    for dst in select m.user_id from public.organization_memberships m
      where m.organization_id=new.tenant_id and m.active and m.role in ('admin','owner')
    loop
     if dst is distinct from worker_id then
      perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,'leave.todo',
       new.request_id,'RR. HH.: solicitud de ausencia pendiente');
     end if;
    end loop;
   end if;
  end if;
 end if;
 return new;
end $$;
create or replace function codezero_private.leave_notification_on_request()
 returns trigger language plpgsql security definer set search_path='' as $$
declare dst uuid;step public.leave_approval_steps%rowtype;worker_id uuid;
begin
 if new.status<>'PENDING_APPROVAL' then return new;end if;
 select e.user_id into worker_id from public.tt_employees e
 where e.organization_id=new.tenant_id and e.id=new.employee_id;
 select * into step from public.leave_approval_steps
 where tenant_id=new.tenant_id and request_id=new.id and status='PENDING'
 order by stage_number limit 1;
 if not found then return new;end if;
 if step.approver_role='DIRECT_MANAGER' then
  dst:=codezero_private.leave_effective_manager(new.tenant_id,step.id);
  if dst is distinct from worker_id then
   perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,
    'leave.todo',new.id,'Tienes una solicitud de ausencia por revisar');
  end if;
 elsif step.approver_role='NAMED_APPROVER' then
  perform codezero_private.leave_enqueue_notice(new.tenant_id,step.approver_actor_id,
   'leave.todo',new.id,'Tienes una solicitud de ausencia por revisar');
 else
  for dst in select m.user_id from public.organization_memberships m
   where m.organization_id=new.tenant_id and m.active and m.role in ('admin','owner')
  loop
   if dst is distinct from worker_id then
    perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,
     'leave.todo',new.id,'RR. HH.: solicitud de ausencia pendiente');
   end if;
  end loop;
 end if;
 return new;
end $$;
