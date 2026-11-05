begin;
do $qa$
declare org uuid; admin_user uuid; emp uuid; pol uuid; bucket uuid;
 future_id uuid; req uuid; idem uuid:=gen_random_uuid(); linked uuid; original_events int;
begin
 select id into admin_user from auth.users order by id limit 1;
 insert into public.organizations(name) values('QA Future Conversion Transaction') returning id into org;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(org,admin_user,'admin','QA HR',true);
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(org,'QA-FUTURE-CONVERT','QA Converted Employee','UTC','2023-01-01') returning id into emp;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(org,'QA Future Converted Vacation','VACATION_STATUTORY','MX_LFT') returning id into pol;
 perform public.leave_assign_policy(org,emp,pol,admin_user,'2025-01-01',null);
 bucket:=public.leave_grant_bucket(org,emp,pol,admin_user,gen_random_uuid(),
 'QA Converted Matured Credit',5,'2026-10-10',null,'ACCRUAL_GRANT');

 -- Simulate an already-matured intent without changing server time;
 -- this is a rollback-only fixture, NOT a public RPC operation.
 insert into public.leave_future_reservations(
 tenant_id,employee_id,policy_id,requested_start,requested_end,
 projected_grant_date,requested_units,projected_units,requested_by_actor_id,idempotency_key,reason
 ) values(org,emp,pol,'2026-12-10','2026-12-10',
 '2026-10-10',1,1,admin_user,idem,'QA conversion')
 returning id into future_id;
 req:=public.leave_submit_request(org,emp,pol,admin_user,
 '2026-12-10','2026-12-10','FULL_DAY','FULL_DAY',
 null,1,1,'[]'::jsonb,'QA conversion',null,null,null,
 jsonb_build_array(jsonb_build_object('bucketId',bucket,'units',1)),idem);
 if req is null then raise exception 'FUTURE_FUNDED_REQUEST_MISSING';end if;
 linked:=public.leave_link_matured_future_reservation(org,future_id,admin_user,req);
 if linked<>req then raise exception 'FUTURE_LINK_WRONG';end if;
 if public.leave_link_matured_future_reservation(org,future_id,admin_user,req)<>req
 then raise exception 'FUTURE_CONVERSION_RETRY_FAILED';end if;
 if (select status from public.leave_future_reservations where id=future_id)<>'CONVERTED'
 then raise exception 'FUTURE_NOT_CONVERTED';end if;
 if (select count(*) from public.leave_future_reservation_events where reservation_id=future_id)<>1
 then raise exception 'FUTURE_CONVERSION_DUPLICATED_EVENT';end if;
 begin
  perform public.leave_cancel_future_reservation(org,future_id,admin_user,'Cannot cancel converted');
  raise exception 'CONVERTED_FUTURE_CANCELLED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_FUTURE_ALREADY_CONVERTED%' then raise;end if;end;
 set constraints all immediate;
end $qa$;
rollback;