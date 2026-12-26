-- Persist employee-level overtime threshold alerts in the existing inbox.
-- Work minutes are calculated from attendance; authorized plans do not count as worked.
create function codezero_private.tt_overtime_limit_alert()
 returns trigger language plpgsql security definer set search_path='' as $$
declare
 cap integer:=540;warn integer:=80;week_day integer:=1;
 start_day date;end_day date;worked integer:=0;planned integer:=0;total integer;
 dst uuid; kind_code text; title_code text;
begin
 select s.weekly_overtime_limit_minutes,s.warning_percent into cap,warn
  from public.tt_approval_settings s where s.organization_id=new.organization_id;
 cap:=coalesce(cap,540); warn:=coalesce(warn,80);
 if cap=0 then return new; end if;
 select coalesce(s.week_starts_on,1) into week_day from public.tt_organization_settings s
  where s.organization_id=new.organization_id;
 week_day:=coalesce(week_day,1);
 start_day:=new.work_date_local -
    ((extract(dow from new.work_date_local)::integer-week_day+7)%7);
 end_day:=start_day+7;
 select coalesce(sum(c.overtime_minutes),0)::integer into worked
  from public.tt_calculated_timecards c
  where c.organization_id=new.organization_id and c.employee_id=new.employee_id
    and c.work_date_local>=start_day and c.work_date_local<end_day;
 select coalesce(sum(r.requested_minutes),0)::integer into planned
  from public.tt_overtime_requests r
  where r.organization_id=new.organization_id and r.employee_id=new.employee_id
    and r.status='APPROVED' and r.work_date_local>=start_day and r.work_date_local<end_day
    and not exists(select 1 from public.tt_calculated_timecards c
       where c.organization_id=r.organization_id and c.employee_id=r.employee_id
         and c.work_date_local=r.work_date_local);
 total:=worked+planned;
 if total*100<cap*warn then return new; end if;
 kind_code:=case when total>=cap then 'time_tracking.overtime.limit'
   else 'time_tracking.overtime.near' end;
 title_code:=case when total>=cap then 'Empleado alcanzó o superó el tope semanal de horas extra'
   else 'Empleado cerca del tope semanal de horas extra' end;
 for dst in
  select m.user_id from public.organization_memberships m
  where m.organization_id=new.organization_id and m.active
    and m.user_id is distinct from (select e.user_id from public.tt_employees e
      where e.organization_id=new.organization_id and e.id=new.employee_id)
    and (m.role in ('owner','admin')
       or m.user_id=(select worker.reports_to from public.tt_employees e
         join public.organization_memberships worker
           on worker.organization_id=e.organization_id and worker.user_id=e.user_id
         where e.organization_id=new.organization_id and e.id=new.employee_id and worker.active))
 loop
  insert into public.business_ops_notifications
   (organization_id,recipient_id,kind,resource_type,resource_id,title)
  values(new.organization_id,dst,kind_code,'tt_employee',new.employee_id,title_code)
  on conflict do nothing;
 end loop;
 return new;
end $$;
revoke all on function codezero_private.tt_overtime_limit_alert() from public,anon,authenticated,service_role;

create trigger tt_ot_alert_on_timecard after insert or update of overtime_minutes
 on public.tt_calculated_timecards for each row
 execute function codezero_private.tt_overtime_limit_alert();
create trigger tt_ot_alert_on_approval after insert or update of status
 on public.tt_overtime_requests for each row
 when (new.status='APPROVED')
 execute function codezero_private.tt_overtime_limit_alert();
