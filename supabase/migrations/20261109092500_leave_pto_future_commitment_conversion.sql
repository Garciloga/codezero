-- Convert a projected MX entitlement intent ONLY after a normal, newly funded,
-- idempotent leave request has been created by the existing leave engine.
create function public.leave_link_matured_future_reservation(
 p_tenant uuid,p_reservation uuid,p_actor uuid,p_request uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare future public.leave_future_reservations%rowtype;
  converted public.leave_requests%rowtype; user_id uuid; actor_role text; is_active boolean;
  employee_zone text; local_today date;
begin
 if p_tenant is null or p_reservation is null or p_actor is null or p_request is null
 then raise exception 'LEAVE_FUTURE_CONVERSION_ARGUMENTS' using errcode='23514';end if;
 select * into future from public.leave_future_reservations
 where tenant_id=p_tenant and id=p_reservation for update;
 if not found then raise exception 'LEAVE_FUTURE_NOT_FOUND' using errcode='23514';end if;
 select e.user_id,coalesce(e.timezone,b.timezone,o.default_timezone,'UTC')
 into user_id,employee_zone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=future.employee_id and e.organization_id=p_tenant;
 select m.role,m.active into actor_role,is_active
 from public.organization_memberships m where m.organization_id=p_tenant and m.user_id=p_actor;
 if not coalesce(is_active,false) or
   (p_actor is distinct from user_id and actor_role not in ('admin','owner'))
 then raise exception 'LEAVE_FUTURE_CONVERSION_FORBIDDEN' using errcode='42501';end if;
 if future.status='CONVERTED' then
   if future.converted_request_id<>p_request then
     raise exception 'LEAVE_FUTURE_CONVERSION_IDEMPOTENCY_REUSED' using errcode='23514';end if;
   return p_request;
 end if;
 if future.status<>'WAITING_ACCRUAL' then raise exception 'LEAVE_FUTURE_CANNOT_CONVERT' using errcode='23514';end if;
 local_today:=(now() at time zone employee_zone)::date;
 if local_today<future.projected_grant_date then
   raise exception 'LEAVE_FUTURE_NOT_MATURED' using errcode='23514';end if;

 select * into converted from public.leave_requests where tenant_id=p_tenant and id=p_request;
 if not found or converted.employee_id<>future.employee_id
    or converted.policy_id<>future.policy_id
    or converted.start_date<>future.requested_start
    or converted.end_date<>future.requested_end
    or converted.net_deductible_units<>future.requested_units
    or converted.status not in ('PENDING_APPROVAL','APPROVED')
 then raise exception 'LEAVE_FUTURE_LINK_REQUEST_MISMATCH' using errcode='23514';end if;

 if not exists(select 1 from public.leave_request_commands c
    where c.tenant_id=p_tenant and c.request_id=p_request
     and c.idempotency_key=future.idempotency_key)
 then raise exception 'LEAVE_FUTURE_LINK_IDEMPOTENCY_MISMATCH' using errcode='23514';end if;

 update public.leave_future_reservations
 set status='CONVERTED',converted_request_id=p_request where id=future.id;
 insert into public.leave_future_reservation_events(tenant_id,reservation_id,actor_id,action,explanation)
 values(p_tenant,future.id,p_actor,'CONVERTED','Converted after accrual maturity and current balance validation');
 return p_request;
end $$;
revoke all on function public.leave_link_matured_future_reservation(uuid,uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_link_matured_future_reservation(uuid,uuid,uuid,uuid) to service_role;
