-- Validate expiry on leave START, not merely the posting date.
create function codezero_private.leave_guard_reservation_lot(
 p_tenant uuid,p_employee uuid,p_policy uuid,p_bucket uuid,p_request_start date
) returns void language plpgsql security definer set search_path='' as $$
declare bucket_row record;
begin
 select effective_from,expires_at,is_closed,cycle_label into bucket_row
 from public.employee_accrual_buckets
 where tenant_id=p_tenant and employee_id=p_employee
   and policy_id=p_policy and id=p_bucket for update;
 if not found or bucket_row.is_closed or bucket_row.cycle_label='__SYSTEM_CLEARING__'
    or bucket_row.effective_from>current_date
    or (bucket_row.expires_at is not null and bucket_row.expires_at<p_request_start)
 then raise exception 'LEAVE_BUCKET_NOT_VALID_THROUGH_START' using errcode='23514';end if;
end $$;
revoke all on function codezero_private.leave_guard_reservation_lot(uuid,uuid,uuid,uuid,date)
 from public,anon,authenticated,service_role;

create or replace function public.leave_submit_request(
 p_tenant uuid,p_employee uuid,p_policy uuid,p_actor uuid,
 p_start date,p_end date,p_start_portion public.day_portion_type,p_end_portion public.day_portion_type,
 p_hours numeric,p_calendar_days integer,p_net_units numeric,
 p_excluded jsonb,p_reason text,p_attachment text,p_certificate text,
 p_delegate uuid,p_allocations jsonb,p_idempotency uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_id uuid; v_cat public.leave_category; v_active boolean; v_freq text;
 v_a jsonb; v_allocated numeric(12,4):=0; v_postings jsonb:='[]'::jsonb;
 v_req public.leave_requests%rowtype; v_existing uuid; v_existing_fingerprint text; v_fingerprint text;
begin
 if p_tenant is null or p_actor is null or p_employee is null or p_policy is null
 or p_start is null or p_end is null or p_end<p_start or p_end-p_start>366
 or p_net_units is null or p_net_units<0 or p_calendar_days<>p_end-p_start+1
 or jsonb_typeof(p_excluded)<>'array' or jsonb_typeof(p_allocations)<>'array'
 or jsonb_array_length(p_allocations)>100 or p_idempotency is null
 then raise exception 'INVALID_LEAVE_REQUEST'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||p_employee::text,0));

 v_fingerprint:=md5(jsonb_build_object('employee',p_employee,'policy',p_policy,'start',p_start,
   'end',p_end,'start_portion',p_start_portion,'end_portion',p_end_portion,
   'hours',p_hours,'calendar',p_calendar_days,'net',p_net_units,'excluded',p_excluded,
   'reason',p_reason,'attachment',p_attachment,'certificate',p_certificate,
   'delegate',p_delegate,'allocations',p_allocations)::text);
 select request_id,request_fingerprint into v_existing,v_existing_fingerprint
 from public.leave_request_commands where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if v_existing is not null then
   if v_existing_fingerprint<>v_fingerprint then raise exception 'IDEMPOTENCY_KEY_REUSED';end if;
   return v_existing;
 end if;

 select category,is_active,policy_config#>>'{accrual_and_tenure,frequency}'
 into v_cat,v_active,v_freq from public.time_off_policies
 where tenant_id=p_tenant and id=p_policy;
 if not found or not v_active then raise exception 'POLICY_UNAVAILABLE';end if;
 perform 1 from public.tt_employees where organization_id=p_tenant and id=p_employee and active;
 if not found then raise exception 'EMPLOYEE_UNAVAILABLE';end if;
 if exists(select 1 from public.leave_requests r where r.tenant_id=p_tenant and r.employee_id=p_employee
   and r.status in ('PENDING_APPROVAL','APPROVED') and r.start_date<=p_end and r.end_date>=p_start)
 then raise exception 'LEAVE_OVERLAP';end if;
 for v_a in select value from jsonb_array_elements(p_allocations) loop
   if nullif(v_a->>'bucketId','') is null or (v_a->>'units')::numeric<=0
   then raise exception 'INVALID_ALLOCATION';end if;
   perform codezero_private.leave_guard_reservation_lot(
     p_tenant,p_employee,p_policy,(v_a->>'bucketId')::uuid,p_start);
   v_allocated:=v_allocated+(v_a->>'units')::numeric(12,4);
 end loop;
 -- For unlimited and unpaid leave, the requested net units remain informational.
 if v_cat not in ('UNPAID_LEAVE','SICK_LEAVE_SOCIAL_SECURITY','MATERNITY_PATERNITY','JURY_DUTY_CIVIC')
    and v_freq<>'NONE_UNLIMITED' and v_allocated<>p_net_units
 then raise exception 'ALLOCATION_SUM_MISMATCH';end if;
 if v_cat in ('UNPAID_LEAVE','SICK_LEAVE_SOCIAL_SECURITY','MATERNITY_PATERNITY','JURY_DUTY_CIVIC')
    or v_freq='NONE_UNLIMITED' then
   if v_allocated<>0 then raise exception 'UNMETERED_LEAVE_WITH_ALLOCATIONS';end if;
 end if;
 insert into public.leave_requests(tenant_id,employee_id,policy_id,start_date,end_date,start_day_portion,
   end_day_portion,requested_hours_per_day,total_calendar_days,net_deductible_units,excluded_dates_breakdown,
   employee_reason,attachment_url,social_security_certificate_folio,delegate_employee_id,status)
 values(p_tenant,p_employee,p_policy,p_start,p_end,p_start_portion,p_end_portion,p_hours,p_calendar_days,
   p_net_units,p_excluded,p_reason,p_attachment,p_certificate,p_delegate,'PENDING_APPROVAL')
 returning id into v_id;
 for v_a in select value from jsonb_array_elements(p_allocations) loop
   v_postings:=v_postings || jsonb_build_array(
     jsonb_build_object('account','AVAILABLE','bucket_id',v_a->>'bucketId','delta',-(v_a->>'units')::numeric,
       'effective',current_date,'type','PENDING_HOLD','request_id',v_id,'description','Pending leave reservation'),
     jsonb_build_object('account','RESERVED','delta',(v_a->>'units')::numeric,
       'effective',current_date,'type','PENDING_HOLD','request_id',v_id,'description','Reserved leave liability')
   );
 end loop;
 if jsonb_array_length(v_postings)>0 then
   perform public.leave_commit_journal(p_tenant,p_employee,p_policy,p_actor,p_idempotency,v_postings);
 end if;
 insert into public.leave_request_commands(tenant_id,employee_id,idempotency_key,request_id,request_fingerprint)
 values(p_tenant,p_employee,p_idempotency,v_id,v_fingerprint);
 return v_id;
end $$;
