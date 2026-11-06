-- Department-level staffing coverage is advisory, but exceeding the configured
-- threshold automatically adds HR as a required reviewer. Missing departments
-- do not produce invented utilization ratios.
create function codezero_private.leave_mark_team_coverage_risk()
returns trigger language plpgsql set search_path='' as $$
declare
 dept uuid; total_staff integer; absent_staff integer;
 max_pct numeric; calculated_pct numeric;
begin
 new.team_concurrency_warning_triggered:=false;
 select department_id into dept from public.tt_employees
 where id=new.employee_id and organization_id=new.tenant_id and active;
 if dept is null then return new;end if;
 select nullif(p.policy_config#>>'{team_coverage_and_approvals,max_concurrent_absent_pct_in_dept}','')::numeric
 into max_pct from public.time_off_policies p
 where p.id=new.policy_id and p.tenant_id=new.tenant_id;
 if max_pct is null or max_pct<0 or max_pct>=100 then return new;end if;
 select count(*) into total_staff from public.tt_employees e
 where e.organization_id=new.tenant_id and e.department_id=dept and e.active;
 if total_staff<1 then return new;end if;
 select count(distinct r.employee_id) into absent_staff
 from public.leave_requests r
 join public.tt_employees e on e.id=r.employee_id and e.organization_id=r.tenant_id
 where r.tenant_id=new.tenant_id and e.department_id=dept and e.active
   and r.status in ('PENDING_APPROVAL','APPROVED')
   and r.employee_id<>new.employee_id
   and r.start_date<=new.end_date and r.end_date>=new.start_date;
 calculated_pct:=(absent_staff+1)*100.0/total_staff;
 new.team_concurrency_warning_triggered:=(calculated_pct>max_pct);
 return new;
end $$;
create trigger leave_coverage_before_submit
 before insert on public.leave_requests
 for each row execute function codezero_private.leave_mark_team_coverage_risk();

create or replace function codezero_private.leave_plan_approval_steps() returns trigger language plpgsql set search_path='' as $$
declare
 emp_user uuid; manager_user uuid; chain jsonb; cat public.leave_category;
 threshold numeric; normalized_units numeric; unit_type text; hours_per_day numeric;
 need_hr boolean; stage_count integer:=0; next_role text;
begin
 if new.status<>'PENDING_APPROVAL' then return new;end if;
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
   or ((chain ? 'HR_ADMIN_IF_LONG_LEAVE') and normalized_units>coalesce(threshold,5))
   or new.team_concurrency_warning_triggered;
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
