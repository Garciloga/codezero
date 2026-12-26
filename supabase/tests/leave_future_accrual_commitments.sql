begin;
do $qa$
declare t uuid; admin_user uuid; employee uuid; policy uuid; first_id uuid; second_id uuid; third_id uuid;
 idemp uuid:=gen_random_uuid(); original_count int; original_balance int;
begin
 select id into admin_user from auth.users order by id limit 1;
 insert into public.organizations(name) values('QA Projected Anniversary Commitments') returning id into t;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(t,admin_user,'admin','QA Admin',true);
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(t,'QA-FUTURE-924','QA Next Anniversary','America/Mexico_City','2025-12-01')
 returning id into employee;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(t,'QA Annual Legal Vacation','VACATION_STATUTORY','MX_LFT') returning id into policy;
 perform public.leave_assign_policy(t,employee,policy,admin_user,'2026-01-01',null);

 first_id:=public.leave_queue_mx_future_reservation(t,employee,policy,admin_user,
   '2026-12-06','2026-12-09',8,8,'Planned leave',idemp);
 if first_id is null then raise exception 'FUTURE_QUEUE_NOT_CREATED';end if;
 if public.leave_queue_mx_future_reservation(t,employee,policy,admin_user,
   '2026-12-06','2026-12-09',8,8,'Planned leave',idemp)<>first_id
 then raise exception 'FUTURE_QUEUE_NOT_IDEMPOTENT';end if;
 if (select projected_grant_date from public.leave_future_reservations where id=first_id)<>'2026-12-01'
 then raise exception 'FUTURE_ANNIVERSARY_INCORRECT';end if;

 begin
 perform public.leave_queue_mx_future_reservation(t,employee,policy,admin_user,
 '2026-12-08','2026-12-08',1,1,'Overlapping commitment',gen_random_uuid());
 raise exception 'FUTURE_OVERLAP_ALLOWED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_FUTURE_DATE_OVERLAP%' then raise;end if;end;

 begin
 perform public.leave_queue_mx_future_reservation(t,employee,policy,admin_user,
 '2026-12-11','2026-12-11',5,5,'Over-budget',gen_random_uuid());
 raise exception 'FUTURE_OVERBUDGET_ALLOWED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_FUTURE_PROJECTED_CAP_EXCEEDED%' then raise;end if;end;
 second_id:=public.leave_queue_mx_future_reservation(t,employee,policy,admin_user,
 '2026-12-11','2026-12-11',4,4,'Within projected entitlement',gen_random_uuid());
 if second_id is null then raise exception 'FUTURE_SECOND_NOT_CREATED';end if;

 select count(*) into original_count from public.leave_ledger_entries where tenant_id=t;
 if original_count<>0 or (select count(*) from public.leave_requests where tenant_id=t)<>0
 then raise exception 'FUTURE_BOOKED_UNEARNED_RIGHTS';end if;
 begin
 update public.leave_future_reservations set projected_units=2 where id=first_id;
 raise exception 'FUTURE_COMMITMENT_MUTABLE';
 exception when sqlstate '55000' then null;end;

 perform public.leave_cancel_future_reservation(t,first_id,admin_user,'Changed plan');
 if (select status from public.leave_future_reservations where id=first_id)<>'CANCELLED'
 then raise exception 'FUTURE_CANCEL_FAILED';end if;
 third_id:=public.leave_queue_mx_future_reservation(t,employee,policy,admin_user,
 '2026-12-13','2026-12-13',8,8,'Reallocated future intent',gen_random_uuid());
 if third_id is null then raise exception 'FUTURE_POOL_NOT_RELEASED';end if;
 if (select count(*) from public.leave_future_reservation_events where tenant_id=t)<>4
 then raise exception 'FUTURE_EVENTS_AUDIT_MISSING';end if;

 set constraints all immediate;
end $qa$;
rollback;