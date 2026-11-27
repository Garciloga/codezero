-- Use the existing offboarding motor for individual, scheduled and bulk departures.
-- Open attendance sessions require an explicit HR close/review before access is removed.
begin;
create or replace function public.offboard_company_member(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare target public.organization_memberships; heir uuid; v_employee uuid;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 -- Same authority as before this guard: owner/admin, or a manager/supervisor with a
 -- can_offboard team grant over the target, and never an actor whose own departure is effective.
 if not public.company_can_offboard(p_org,p_actor,p_target) then raise exception 'FORBIDDEN';end if;
 if p_actor=p_target then raise exception 'SELF';end if;
 if p_reason not in ('left_company','role_change','license_reassigned','other') then raise exception 'INVALID_REASON';end if;
 select * into target from public.organization_memberships where organization_id=p_org and user_id=p_target for update;
 if target.user_id is null or not target.active then raise exception 'INACTIVE';end if;
 if target.role='owner' then raise exception 'OWNER';end if;
 if p_successor is not null and (p_successor=p_target or not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_successor and active and role<>'learner')) then raise exception 'SUCCESSOR_INVALID';end if;
 -- Serialize with the clock-in gate on the employee row. A concurrent clock-in
 -- either finishes before this check or sees the inactive employee and rejects.
 select e.id into v_employee from public.tt_employees e
 where e.organization_id=p_org and e.user_id=p_target for update;
 if v_employee is not null and exists(
  select 1 from public.tt_work_sessions s where s.organization_id=p_org
   and s.employee_id=v_employee and s.state in ('WORKING','ON_BREAK','ON_MEAL')
 ) then raise exception 'ATTENDANCE_SESSION_OPEN';end if;
 heir=coalesce(p_successor,target.reports_to);
 update public.organization_memberships set reports_to=case when user_id=heir then target.reports_to else heir end
 where organization_id=p_org and reports_to=p_target;
 delete from public.organization_team_grants where organization_id=p_org and user_id=p_target;
 delete from public.organization_team_members where organization_id=p_org and user_id=p_target;
 update public.organization_memberships set active=false,can_brand=false,reports_to=null where organization_id=p_org and user_id=p_target;
 if v_employee is not null then
  update public.tt_employees set active=false where organization_id=p_org and id=v_employee;
 end if;
 perform public.rebuild_organization_access(p_org);
 insert into public.company_seat_events(organization_id,actor_id,target_id,action,reason) values(p_org,p_actor,p_target,'offboarded',p_reason);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_target,'member_offboarded',jsonb_build_object('reason',p_reason,'successor',heir));
end $$;

-- The API's employee check is not enough during a simultaneous clock-in.
create function codezero_private.tt_reject_inactive_clock_in() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_active boolean;v_user uuid;
begin
 if new.state<>'WORKING' then return new;end if;
 select e.active,e.user_id into v_active,v_user from public.tt_employees e
 where e.organization_id=new.organization_id and e.id=new.employee_id for share;
 if not found or not v_active then raise exception 'EMPLOYEE_INACTIVE';end if;
 if v_user is not null and not exists(
  select 1 from public.organization_memberships m where m.organization_id=new.organization_id
   and m.user_id=v_user and m.active
 ) then raise exception 'EMPLOYEE_INACTIVE';end if;
 return new;
end $$;
create trigger tt_employee_active_clock_in_gate before insert on public.tt_work_sessions
for each row execute function codezero_private.tt_reject_inactive_clock_in();
commit;
