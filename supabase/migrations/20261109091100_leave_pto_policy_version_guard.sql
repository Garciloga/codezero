-- QA improvement: policy history protection; inactive policies still permit cancellation/rejection.
create or replace function codezero_private.leave_validate_request_constraints()
returns trigger language plpgsql set search_path='' as $$
declare
 cfg jsonb; cat public.leave_category; jurisdiction text;
 tracking_unit text; daily_hours numeric; min_units numeric; max_units numeric;
 notice_days integer; long_notice integer; long_threshold numeric;
 waiting_period integer; employee_hire date; employee_timezone text;
 today_local date; blackout jsonb; from_day date; to_day date;
 attachment_mandatory boolean; attachment_after integer;
 planned boolean; active_policy boolean;
begin
 select p.policy_config,p.category,p.jurisdiction_code,p.is_active
 into cfg,cat,jurisdiction,active_policy
 from public.time_off_policies p
 where p.id=new.policy_id and p.tenant_id=new.tenant_id;
 if not found then raise exception 'LEAVE_POLICY_UNAVAILABLE' using errcode='23514';end if;
 if not active_policy and (tg_op='INSERT' or (tg_op='UPDATE' and new.status='APPROVED' and old.status<>'APPROVED'))
 then raise exception 'LEAVE_POLICY_INACTIVE' using errcode='23514';end if;

 select e.hired_on,coalesce(e.timezone,b.timezone,o.default_timezone,'UTC')
 into employee_hire,employee_timezone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.tenant_id;
 if not found then raise exception 'LEAVE_EMPLOYEE_NOT_FOUND' using errcode='23514';end if;
 today_local:=(now() at time zone employee_timezone)::date;
 planned:=cat in ('VACATION_STATUTORY','PERSONAL_PTO','COMP_TIME_USED');
 if new.total_calendar_days<>new.end_date-new.start_date+1 or
   new.total_calendar_days<1 or new.total_calendar_days>367
 then raise exception 'LEAVE_INVALID_DATE_WINDOW' using errcode='23514';end if;
 if new.net_deductible_units<0 then raise exception 'LEAVE_NEGATIVE_UNITS' using errcode='23514';end if;

 if planned and new.status in ('PENDING_APPROVAL','APPROVED') then
   if new.net_deductible_units=0 then raise exception 'LEAVE_ZERO_WORKING_UNITS' using errcode='23514';end if;
   tracking_unit:=coalesce(cfg#>>'{unit_settings,tracking_unit}','DAYS');
   daily_hours:=coalesce((cfg#>>'{unit_settings,standard_hours_per_day}')::numeric,8);
   if daily_hours<=0 then raise exception 'LEAVE_INVALID_STANDARD_HOURS' using errcode='23514';end if;
   min_units:=coalesce((cfg#>>'{request_constraints,min_consecutive_days_per_request}')::numeric,1);
   max_units:=coalesce((cfg#>>'{request_constraints,max_consecutive_days_per_request}')::numeric,366);
   if tracking_unit='HOURS' then
     min_units:=min_units*daily_hours;
     max_units:=max_units*daily_hours;
   end if;
   if new.net_deductible_units<min_units or new.net_deductible_units>max_units
   then raise exception 'LEAVE_REQUEST_LENGTH_OUT_OF_POLICY' using errcode='23514';end if;

   if tg_op='INSERT' then
     notice_days:=greatest(0,coalesce((cfg#>>'{request_constraints,min_advance_notice_days}')::integer,0));
     long_notice:=greatest(0,coalesce((cfg#>>'{request_constraints,min_advance_notice_for_long_leave_days}')::integer,0));
     long_threshold:=coalesce((cfg#>>'{request_constraints,long_leave_threshold_days}')::numeric,5);
     if tracking_unit='HOURS' then long_threshold:=long_threshold*daily_hours;end if;
     if new.net_deductible_units>long_threshold then notice_days:=greatest(notice_days,long_notice);end if;
     if new.start_date<today_local+notice_days
     then raise exception 'LEAVE_ADVANCE_NOTICE_REQUIRED' using errcode='23514';end if;

     waiting_period:=greatest(0,coalesce((cfg#>>'{accrual_and_tenure,waiting_period_days_from_hire}')::integer,0));
     if waiting_period>0 and (employee_hire is null or new.start_date<employee_hire+waiting_period)
     then raise exception 'LEAVE_WAITING_PERIOD_NOT_MET' using errcode='23514';end if;
     for blackout in
       select value from jsonb_array_elements(
         case when jsonb_typeof(cfg#>'{request_constraints,blackout_periods}')='array'
           then cfg#>'{request_constraints,blackout_periods}' else '[]'::jsonb end)
     loop
       from_day:=(blackout->>'start_date')::date;
       to_day:=(blackout->>'end_date')::date;
       if from_day is not null and to_day is not null
        and from_day<=new.end_date and to_day>=new.start_date
       then raise exception 'LEAVE_BLACKOUT_PERIOD' using errcode='23514';end if;
     end loop;
   end if;
 end if;

 attachment_mandatory:=coalesce((cfg#>>'{request_constraints,require_attachment}')::boolean,false);
 attachment_after:=coalesce((cfg#>>'{request_constraints,require_attachment_after_consecutive_days}')::integer,0);
 if new.status='APPROVED' then
   if cat='SICK_LEAVE_SOCIAL_SECURITY' and jurisdiction='MX_LFT' and
     nullif(btrim(coalesce(new.social_security_certificate_folio,'')),'') is null
   then raise exception 'LEAVE_IMSS_CERTIFICATE_REQUIRED' using errcode='23514';end if;
   if attachment_mandatory or (attachment_after>0 and new.total_calendar_days>attachment_after) then
     if nullif(btrim(coalesce(new.attachment_url,'')),'') is null
     then raise exception 'LEAVE_ATTACHMENT_REQUIRED' using errcode='23514';end if;
   end if;
 end if;
 return new;
end $$;


-- A new policy ID is required for materially changed rules after employee assignment.
-- Status/name can be changed without falsifying historical entitlements.
create function codezero_private.leave_guard_policy_version()
returns trigger language plpgsql set search_path='' as $$
declare used boolean;
begin
 select exists(
   select 1 from public.employee_time_off_policy_assignments x where x.policy_id=old.id
 ) or exists(
   select 1 from public.employee_accrual_buckets b where b.policy_id=old.id
 ) or exists(
   select 1 from public.leave_requests r where r.policy_id=old.id
 ) into used;
 if tg_op='DELETE' then
   if used then raise exception 'LEAVE_HISTORIC_POLICY_CANNOT_BE_DELETED' using errcode='23514';end if;
   return old;
 end if;
 if used and row(new.tenant_id,new.category,new.jurisdiction_code,new.is_paid,new.policy_config)
 is distinct from row(old.tenant_id,old.category,old.jurisdiction_code,old.is_paid,old.policy_config)
 then raise exception 'LEAVE_POLICY_VERSION_REQUIRED' using errcode='23514';end if;
 new.updated_at:=now();
 return new;
end $$;
create trigger leave_policy_version_guard before update or delete on public.time_off_policies
 for each row execute function codezero_private.leave_guard_policy_version();
