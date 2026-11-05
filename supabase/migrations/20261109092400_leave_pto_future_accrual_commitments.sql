-- Future leave *intent* on a single upcoming MX LFT anniversary.
-- This is NOT an accrued balance, a payable debt, or an approved leave request.
-- The employee must resubmit through the normal leave flow after grant maturity.
create table public.leave_future_reservations(
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 employee_id uuid not null,
 policy_id uuid not null,
 requested_start date not null,
 requested_end date not null,
 projected_grant_date date not null,
 requested_units numeric(10,4) not null check(requested_units>0),
 projected_units numeric(10,4) not null check(projected_units>0),
 requested_by_actor_id uuid not null,
 idempotency_key uuid not null,
 reason text,
 status text not null default 'WAITING_ACCRUAL'
   check(status in ('WAITING_ACCRUAL','CANCELLED','CONVERTED')),
 converted_request_id uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(tenant_id,policy_id) references public.time_off_policies(tenant_id,id),
 foreign key(tenant_id,requested_by_actor_id) references public.organization_memberships(organization_id,user_id),
 foreign key(tenant_id,converted_request_id) references public.leave_requests(tenant_id,id),
 constraint leave_future_valid_dates check(requested_end>=requested_start
  and requested_end-requested_start between 0 and 366),
 constraint leave_future_projected_within_total check(projected_units<=requested_units),
 constraint leave_future_conversion_link check(
  (status='CONVERTED' and converted_request_id is not null)
  or (status<>'CONVERTED' and converted_request_id is null))
);
create index leave_future_employee_grant_idx on public.leave_future_reservations
 (tenant_id,employee_id,policy_id,projected_grant_date,status);
create index leave_future_request_idx on public.leave_future_reservations
 (tenant_id,requested_start,requested_end);
alter table public.leave_future_reservations enable row level security;
revoke all on public.leave_future_reservations from public,anon,authenticated,service_role;
grant select on public.leave_future_reservations to service_role;

alter table public.leave_future_reservations add constraint leave_future_identity unique(tenant_id,id);

create table public.leave_future_reservation_events(
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 reservation_id uuid not null,
 actor_id uuid not null,
 action text not null check(action in ('QUEUED','CANCELLED','CONVERTED')),
 explanation text,
 created_at timestamptz not null default now(),
 foreign key(tenant_id,reservation_id) references public.leave_future_reservations(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_future_events_idx on public.leave_future_reservation_events
 (tenant_id,reservation_id,created_at);
alter table public.leave_future_reservation_events enable row level security;
revoke all on public.leave_future_reservation_events from public,anon,authenticated,service_role;
grant select on public.leave_future_reservation_events to service_role;
create trigger leave_future_events_immutable before update or delete
 on public.leave_future_reservation_events for each row execute function codezero_private.leave_immutable();
create trigger leave_future_events_no_truncate before truncate on public.leave_future_reservation_events
 for each statement execute function codezero_private.leave_immutable();

create function codezero_private.leave_future_mutation_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'LEAVE_FUTURE_CANNOT_DELETE' using errcode='55000';end if;
 if row(new.tenant_id,new.employee_id,new.policy_id,new.requested_start,new.requested_end,
     new.projected_grant_date,new.requested_units,new.projected_units,new.requested_by_actor_id,
     new.idempotency_key,new.reason,new.created_at) is distinct from
    row(old.tenant_id,old.employee_id,old.policy_id,old.requested_start,old.requested_end,
     old.projected_grant_date,old.requested_units,old.projected_units,old.requested_by_actor_id,
     old.idempotency_key,old.reason,old.created_at)
 then raise exception 'LEAVE_FUTURE_INTENT_IMMUTABLE' using errcode='55000';end if;
 if old.status<>'WAITING_ACCRUAL' or new.status not in ('CONVERTED','CANCELLED')
 then raise exception 'LEAVE_FUTURE_INVALID_TRANSITION' using errcode='23514';end if;
 new.updated_at:=now();
 return new;
end $$;
create trigger leave_future_mutation_guard before update or delete on public.leave_future_reservations
 for each row execute function codezero_private.leave_future_mutation_guard();
create trigger leave_future_no_truncate before truncate on public.leave_future_reservations
 for each statement execute function codezero_private.leave_immutable();

create function public.leave_queue_mx_future_reservation(
 p_tenant uuid,p_employee uuid,p_policy uuid,p_actor uuid,
 p_start date,p_end date,p_requested_units numeric,p_projected_units numeric,
 p_reason text,p_idempotency uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 emp record; policy record; local_today date; next_anniversary date;
 completed_years integer; annual_days numeric; currently_queued numeric; reservation_id uuid;
 earlier record; actor record; overlap_count integer;
begin
 if p_tenant is null or p_employee is null or p_policy is null or p_actor is null
  or p_start is null or p_end is null or p_idempotency is null
  or p_end<p_start or p_end-p_start>366
  or p_requested_units<=0 or p_projected_units<=0
  or p_projected_units>p_requested_units
 then raise exception 'LEAVE_FUTURE_INVALID_INPUT' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended('leave-future:'||
   p_tenant::text||p_employee::text||p_policy::text,0));
 select id,requested_start,requested_end,requested_units,projected_units,policy_id,
  employee_id,reason into earlier
 from public.leave_future_reservations
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
   if earlier.employee_id<>p_employee or earlier.policy_id<>p_policy or
     earlier.requested_start<>p_start or earlier.requested_end<>p_end or
     earlier.requested_units<>p_requested_units or earlier.projected_units<>p_projected_units or
     earlier.reason is distinct from p_reason
   then raise exception 'LEAVE_FUTURE_IDEMPOTENCY_REUSED' using errcode='23514';end if;
   return earlier.id;
 end if;

 select e.hired_on,e.active,coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') as timezone,e.user_id
 into emp from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.organization_id=p_tenant and e.id=p_employee;
 if not found or not emp.active or emp.hired_on is null
 then raise exception 'LEAVE_FUTURE_EMPLOYEE_INVALID' using errcode='23514';end if;
 select m.role,m.active into actor from public.organization_memberships m
 where m.organization_id=p_tenant and m.user_id=p_actor;
 if not found or not actor.active or
  (p_actor is distinct from emp.user_id and actor.role not in ('admin','owner'))
 then raise exception 'LEAVE_FUTURE_ACTOR_FORBIDDEN' using errcode='42501';end if;

 select category,jurisdiction_code,is_active,policy_config#>>'{accrual_and_tenure,frequency}' as frequency,
  policy_config#>>'{unit_settings,tracking_unit}' as tracking
 into policy from public.time_off_policies
 where tenant_id=p_tenant and id=p_policy;
 if not found or not policy.is_active or policy.category<>'VACATION_STATUTORY'
   or policy.jurisdiction_code<>'MX_LFT'
   or policy.frequency<>'ANNUAL_ANNIVERSARY'
   or policy.tracking<>'DAYS'
 then raise exception 'LEAVE_FUTURE_MX_ONLY' using errcode='23514';end if;

 local_today:=(now() at time zone emp.timezone)::date;
 completed_years:=extract(year from age(local_today,emp.hired_on))::integer;
 next_anniversary:=(emp.hired_on+make_interval(years=>completed_years+1))::date;
 if next_anniversary<=local_today or p_start<next_anniversary then
   raise exception 'LEAVE_FUTURE_ANNIVERSARY_NOT_ELIGIBLE' using errcode='23514';end if;
 if p_start>next_anniversary+366 then
   raise exception 'LEAVE_FUTURE_HORIZON_TOO_LONG' using errcode='23514';end if;
 if not exists(select 1 from public.employee_time_off_policy_assignments a
   where a.tenant_id=p_tenant and a.employee_id=p_employee and a.policy_id=p_policy
     and a.effective_from<=next_anniversary
     and (a.effective_to is null or a.effective_to>=p_end))
 then raise exception 'LEAVE_FUTURE_POLICY_NOT_ASSIGNED' using errcode='23514';end if;
 if exists(select 1 from public.leave_requests r where r.tenant_id=p_tenant
   and r.employee_id=p_employee and r.status in ('APPROVED','PENDING_APPROVAL')
   and r.start_date<=p_end and r.end_date>=p_start)
   or exists(select 1 from public.leave_future_reservations r where r.tenant_id=p_tenant
   and r.employee_id=p_employee and r.status='WAITING_ACCRUAL'
   and r.requested_start<=p_end and r.requested_end>=p_start)
 then raise exception 'LEAVE_FUTURE_DATE_OVERLAP' using errcode='23514';end if;

 if completed_years+1<=5 then annual_days:=10+2*(completed_years+1);
 else annual_days:=22+2*floor(((completed_years+1)-6)::numeric/5);end if;
 select coalesce(sum(projected_units),0) into currently_queued
 from public.leave_future_reservations
 where tenant_id=p_tenant and employee_id=p_employee and policy_id=p_policy
  and projected_grant_date=next_anniversary and status='WAITING_ACCRUAL';
 if currently_queued+p_projected_units>annual_days then
   raise exception 'LEAVE_FUTURE_PROJECTED_CAP_EXCEEDED' using errcode='23514';end if;

 insert into public.leave_future_reservations(
  tenant_id,employee_id,policy_id,requested_start,requested_end,
  projected_grant_date,requested_units,projected_units,
  requested_by_actor_id,idempotency_key,reason
 ) values(p_tenant,p_employee,p_policy,p_start,p_end,
   next_anniversary,p_requested_units,p_projected_units,p_actor,p_idempotency,p_reason)
 returning id into reservation_id;
 insert into public.leave_future_reservation_events(tenant_id,reservation_id,actor_id,action)
 values(p_tenant,reservation_id,p_actor,'QUEUED');
 return reservation_id;
end $$;
revoke all on function public.leave_queue_mx_future_reservation(uuid,uuid,uuid,uuid,date,date,numeric,numeric,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_queue_mx_future_reservation(uuid,uuid,uuid,uuid,date,date,numeric,numeric,text,uuid)
 to service_role;

create function public.leave_cancel_future_reservation(
 p_tenant uuid,p_reservation uuid,p_actor uuid,p_reason text
) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.leave_future_reservations%rowtype; owner_user uuid; actor_role text; actor_active boolean;
begin
 if p_tenant is null or p_reservation is null or p_actor is null
   or nullif(btrim(coalesce(p_reason,'')),'') is null
 then raise exception 'LEAVE_FUTURE_CANCEL_INVALID' using errcode='23514';end if;
 select * into r from public.leave_future_reservations
 where tenant_id=p_tenant and id=p_reservation for update;
 if not found then raise exception 'LEAVE_FUTURE_NOT_FOUND' using errcode='23514';end if;
 select user_id into owner_user from public.tt_employees where organization_id=p_tenant and id=r.employee_id;
 select role,active into actor_role,actor_active from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(actor_active,false) or
   (p_actor is distinct from owner_user and actor_role not in ('admin','owner'))
 then raise exception 'LEAVE_FUTURE_CANCEL_FORBIDDEN' using errcode='42501';end if;
 if r.status='CANCELLED' then return r.id;end if;
 if r.status<>'WAITING_ACCRUAL' then raise exception 'LEAVE_FUTURE_ALREADY_CONVERTED' using errcode='23514';end if;
 update public.leave_future_reservations set status='CANCELLED' where id=r.id;
 insert into public.leave_future_reservation_events(tenant_id,reservation_id,actor_id,action,explanation)
 values(p_tenant,r.id,p_actor,'CANCELLED',p_reason);
 return r.id;
end $$;
revoke all on function public.leave_cancel_future_reservation(uuid,uuid,uuid,text)
 from public,anon,authenticated;
grant execute on function public.leave_cancel_future_reservation(uuid,uuid,uuid,text) to service_role;
