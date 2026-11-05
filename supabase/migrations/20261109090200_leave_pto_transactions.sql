-- Atomic leave workflow using the immutable double-entry writer.
-- Idempotency is persisted even for unmetered leave (which posts no balance journal).
create table public.leave_request_commands (
 tenant_id uuid not null references public.organizations(id),
 employee_id uuid not null,
 idempotency_key uuid not null,
 request_id uuid not null unique references public.leave_requests(id),
 request_fingerprint text not null,
 created_at timestamptz not null default now(),
 primary key(tenant_id,idempotency_key),
 foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id)
);
alter table public.leave_request_commands enable row level security;
revoke all on public.leave_request_commands from public,anon,authenticated;
grant select on public.leave_request_commands to service_role;

create trigger leave_request_commands_immutable before update or delete on public.leave_request_commands
 for each row execute function codezero_private.leave_immutable();
create trigger leave_request_commands_no_truncate before truncate on public.leave_request_commands
 for each statement execute function codezero_private.leave_immutable();
-- Mutations use server_role-only RPCs after app-level tt_my_context authorization.
create function public.leave_submit_request(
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
revoke all on function public.leave_submit_request(uuid,uuid,uuid,uuid,date,date,public.day_portion_type,public.day_portion_type,numeric,integer,numeric,jsonb,text,text,text,uuid,jsonb,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_submit_request(uuid,uuid,uuid,uuid,date,date,public.day_portion_type,public.day_portion_type,numeric,integer,numeric,jsonb,text,text,text,uuid,jsonb,uuid)
 to service_role;

create function public.leave_decide_request(
 p_tenant uuid,p_request uuid,p_actor uuid,p_decision public.leave_request_status,
 p_reason text,p_idempotency uuid
) returns public.leave_request_status language plpgsql security definer set search_path='' as $$
declare
 v_req public.leave_requests%rowtype; v_line record;
 v_postings jsonb:='[]'::jsonb; v_amount numeric(12,4);
 v_old_status public.leave_request_status; v_holds int:=0;
begin
 if p_tenant is null or p_actor is null or p_request is null or p_idempotency is null
 or p_decision not in ('APPROVED','REJECTED','CANCELLED','INTERRUPTED_BY_SICK_LEAVE')
 then raise exception 'INVALID_DECISION';end if;
 select * into v_req from public.leave_requests where tenant_id=p_tenant and id=p_request for update;
 if not found then raise exception 'LEAVE_REQUEST_NOT_FOUND';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||v_req.employee_id::text,0));
 v_old_status:=v_req.status;
 if p_decision='APPROVED' and exists(
    select 1 from public.tt_work_sessions sess
    where sess.organization_id=p_tenant and sess.employee_id=v_req.employee_id
    and sess.state in ('WORKING','ON_BREAK','ON_MEAL')
    and sess.work_date_local between v_req.start_date and v_req.end_date
 ) then raise exception 'LEAVE_CONFLICTS_WITH_OPEN_WORK_SESSION';end if;
 if v_old_status='PENDING_APPROVAL' and p_decision in ('APPROVED','REJECTED','CANCELLED') then
   for v_line in
     select e.bucket_id, -sum(e.units_delta) as held_units
     from public.leave_ledger_entries e
     join public.employee_accrual_buckets b on b.id=e.bucket_id
     where e.leave_request_id=p_request and e.transaction_type='PENDING_HOLD'
       and e.tenant_id=p_tenant and b.cycle_label<>'__SYSTEM_CLEARING__'
     group by e.bucket_id
   loop
     v_holds:=v_holds+1;
     v_amount:=v_line.held_units;
     v_postings:=v_postings || jsonb_build_array(
       jsonb_build_object('account','AVAILABLE','bucket_id',v_line.bucket_id,
         'delta',v_amount,'effective',current_date,'type','HOLD_RELEASED',
         'request_id',p_request,'description','Release pending reservation'),
       jsonb_build_object('account','RESERVED','delta',-v_amount,
         'effective',current_date,'type','HOLD_RELEASED','request_id',p_request,'description','Release reserved liability')
     );
     if p_decision='APPROVED' then
       v_postings:=v_postings || jsonb_build_array(
         jsonb_build_object('account','AVAILABLE','bucket_id',v_line.bucket_id,
           'delta',-v_amount,'effective',current_date,'type','TAKEN_DEDUCTION',
           'request_id',p_request,'description','Approved leave deduction'),
         jsonb_build_object('account','CONSUMED','delta',v_amount,
           'effective',current_date,'type','TAKEN_DEDUCTION','request_id',p_request,'description','Approved time off consumed')
       );
     end if;
   end loop;
 elsif v_old_status='APPROVED' and p_decision in ('CANCELLED','INTERRUPTED_BY_SICK_LEAVE') then
   for v_line in
     select e.bucket_id,-sum(e.units_delta) as taken_units
     from public.leave_ledger_entries e
     join public.employee_accrual_buckets b on b.id=e.bucket_id
     where e.leave_request_id=p_request and e.transaction_type='TAKEN_DEDUCTION'
       and e.tenant_id=p_tenant and b.cycle_label<>'__SYSTEM_CLEARING__'
     group by e.bucket_id
   loop
     v_amount:=v_line.taken_units;
     v_postings:=v_postings || jsonb_build_array(
       jsonb_build_object('account','AVAILABLE','bucket_id',v_line.bucket_id,
         'delta',v_amount,'effective',current_date,
         'type',case when p_decision='INTERRUPTED_BY_SICK_LEAVE' then 'SICK_LEAVE_INTERRUPTION_REFUND' else 'MANUAL_ADJUSTMENT' end,
         'request_id',p_request,'description','Approved leave refunded'),
       jsonb_build_object('account','CONSUMED','delta',-v_amount,
         'effective',current_date,'type','MANUAL_ADJUSTMENT','request_id',p_request,'description','Reversal of consumed PTO')
     );
   end loop;
 else
   raise exception 'INVALID_STATUS_TRANSITION';
 end if;
 if p_decision in ('REJECTED','CANCELLED','INTERRUPTED_BY_SICK_LEAVE') and nullif(btrim(coalesce(p_reason,'')),'') is null then
   raise exception 'DECISION_REASON_REQUIRED';end if;
 -- If a bucket expires between reservation and decision, refund/release must be
 -- handled by a jurisdiction-specific replacement cycle; never silently forfeit.
 if jsonb_array_length(v_postings)>0 then
   perform public.leave_commit_journal(p_tenant,v_req.employee_id,v_req.policy_id,p_actor,p_idempotency,v_postings);
 end if;
 update public.leave_requests set status=p_decision,
   approved_by_actor_id=case when p_decision='APPROVED' then p_actor else approved_by_actor_id end,
   approved_at=case when p_decision='APPROVED' then clock_timestamp() else approved_at end,
   rejection_or_cancellation_reason=case when p_decision<>'APPROVED' then p_reason else null end,
   updated_at=clock_timestamp()
 where id=p_request;
 return p_decision;
end $$;
revoke all on function public.leave_decide_request(uuid,uuid,uuid,public.leave_request_status,text,uuid) from public,anon,authenticated;
grant execute on function public.leave_decide_request(uuid,uuid,uuid,public.leave_request_status,text,uuid) to service_role;
