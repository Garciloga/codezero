-- Recontratación de exempleados. Reutiliza la misma membresía y la misma ficha de asistencia
-- (el historial no se duplica ni se borra) y abre un periodo laboral nuevo en el expediente.
-- La persona vuelve solo al aceptar una invitación con su correo verificado; nunca se le
-- reactiva sin su aceptación. Entra con permisos mínimos: sin equipos, sin reportes directos
-- y sin rol de administrador (se asignan después de forma explícita).
begin;
create table public.company_rehires(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 user_id uuid not null,
 invitation_id uuid not null unique references public.organization_invitations(id),
 contract_start date not null,
 job_title text not null check(length(btrim(job_title)) between 2 and 160),
 role text not null check(role in ('learner','supervisor','manager')),
 status text not null default 'PENDING' check(status in ('PENDING','COMPLETED','CANCELLED')),
 contract_id uuid,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id),
 check((status='COMPLETED')=(contract_id is not null and completed_at is not null))
);
create unique index company_rehires_one_pending on public.company_rehires(organization_id,user_id) where status='PENDING';
create index company_rehires_org_created_idx on public.company_rehires(organization_id,created_at desc);
alter table public.company_rehires enable row level security;
revoke all on public.company_rehires from public,anon,authenticated;
grant select,insert,update on public.company_rehires to service_role;

create function public.company_start_rehire(p_org uuid,p_actor uuid,p_target uuid,p_start date,p_job_title text,p_role text default 'learner')
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_member public.organization_memberships;v_email text;v_invite uuid;v_rehire uuid;v_last_departure timestamptz;
begin
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor
  and m.active and m.role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 if p_role is null or p_role not in ('learner','supervisor','manager') then raise exception 'INVALID_ROLE';end if;
 if p_job_title is null or length(btrim(p_job_title)) not between 2 and 160 then raise exception 'INVALID_JOB_TITLE';end if;
 if p_start is null or p_start<current_date-30 or p_start>current_date+90 then raise exception 'INVALID_START';end if;
 select * into v_member from public.organization_memberships where organization_id=p_org and user_id=p_target for update;
 if v_member.user_id is null then raise exception 'NOT_A_FORMER_EMPLOYEE';end if;
 if v_member.active then raise exception 'ALREADY_ACTIVE';end if;
 if v_member.role='owner' then raise exception 'OWNER';end if;
 v_email:=codezero_private.company_verified_email(p_target);
 if v_email is null then raise exception 'NO_VERIFIED_EMAIL';end if;
 if exists(select 1 from public.company_rehires where organization_id=p_org and user_id=p_target and status='PENDING')
  then raise exception 'REHIRE_PENDING';end if;
 if exists(select 1 from public.hr_employee_contracts k where k.organization_id=p_org and k.user_id=p_target
  and k.contract_status<>'DRAFT' and (k.ended_on is null or k.ended_on>=p_start)) then raise exception 'CONTRACT_STILL_OPEN';end if;
 select max(e.created_at) into v_last_departure from public.company_seat_events e
 where e.organization_id=p_org and e.target_id=p_target and e.action='offboarded';
 if v_last_departure is not null and p_start<=(v_last_departure at time zone 'America/Mexico_City')::date then
  raise exception 'START_BEFORE_DEPARTURE';end if;
 v_invite:=public.create_company_invitation(p_org,p_actor,v_email,p_role,null,null);
 insert into public.company_rehires(organization_id,user_id,invitation_id,contract_start,job_title,role,created_by)
 values(p_org,p_target,v_invite,p_start,btrim(p_job_title),p_role,p_actor) returning id into v_rehire;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 values(p_org,p_actor,p_target,'rehire_started',jsonb_build_object('rehire',v_rehire,'invitation',v_invite,'start',p_start,'role',p_role));
 return jsonb_build_object('rehireId',v_rehire,'invitationId',v_invite);
end $$;

create function public.company_cancel_rehire(p_org uuid,p_actor uuid,p_rehire uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare v_row public.company_rehires;
begin
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor
  and m.active and m.role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 select * into v_row from public.company_rehires where organization_id=p_org and id=p_rehire for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if v_row.status<>'PENDING' then raise exception 'NOT_PENDING';end if;
 update public.organization_invitations set revoked_at=now() where id=v_row.invitation_id and accepted_at is null and revoked_at is null;
 update public.company_rehires set status='CANCELLED' where id=p_rehire;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 values(p_org,p_actor,v_row.user_id,'rehire_cancelled',jsonb_build_object('rehire',p_rehire));
end $$;

-- La baja cierra el contrato vigente del expediente (antes quedaba abierto y la rotación no la contaba).
create or replace function public.offboard_company_member(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare target public.organization_memberships; heir uuid; v_employee uuid; v_today date;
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
 -- The employment record ends with the departure: last day = departure date in the company zone.
 select (now() at time zone coalesce((select st.default_timezone from public.tt_organization_settings st
  where st.organization_id=p_org),'America/Mexico_City'))::date into v_today;
 update public.hr_employee_contracts set ended_on=greatest(started_on,v_today),contract_status='ENDED'
 where organization_id=p_org and user_id=p_target and contract_status='ACTIVE'
  and (ended_on is null or ended_on>v_today);
 perform public.rebuild_organization_access(p_org);
 insert into public.company_seat_events(organization_id,actor_id,target_id,action,reason) values(p_org,p_actor,p_target,'offboarded',p_reason);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_target,'member_offboarded',jsonb_build_object('reason',p_reason,'successor',heir));
end $$;

-- Al aceptar la invitación de recontratación se abre el periodo nuevo en el expediente.
create function codezero_private.company_complete_rehire() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_row public.company_rehires;v_employee uuid;v_contract uuid;
begin
 if new.accepted_user_id is null or old.accepted_user_id is not null then return new;end if;
 select * into v_row from public.company_rehires where invitation_id=new.id and status='PENDING' for update;
 if not found then return new;end if;
 if v_row.user_id<>new.accepted_user_id then raise exception 'REHIRE_IDENTITY_MISMATCH';end if;
 select id into v_employee from public.tt_employees where organization_id=v_row.organization_id and user_id=v_row.user_id;
 insert into public.hr_employee_contracts(organization_id,user_id,tt_employee_id,started_on,contract_status,created_by)
 values(v_row.organization_id,v_row.user_id,v_employee,v_row.contract_start,'ACTIVE',v_row.created_by)
 returning id into v_contract;
 insert into public.hr_employee_contract_versions(organization_id,contract_id,version_no,effective_date,change_type,job_title,created_by)
 values(v_row.organization_id,v_contract,1,v_row.contract_start,'INITIAL',v_row.job_title,v_row.created_by);
 insert into public.hr_employee_contract_activity(organization_id,contract_id,actor_id,action,detail)
 values(v_row.organization_id,v_contract,v_row.created_by,'CREATED',
  jsonb_build_object('source','REHIRE','rehire',v_row.id,'started_on',v_row.contract_start,'job_title',v_row.job_title));
 update public.company_rehires set status='COMPLETED',contract_id=v_contract,completed_at=now() where id=v_row.id;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 values(v_row.organization_id,v_row.user_id,v_row.user_id,'rehire_completed',jsonb_build_object('rehire',v_row.id,'contract',v_contract));
 return new;
end $$;
create trigger company_complete_rehire after update of accepted_user_id on public.organization_invitations
for each row execute function codezero_private.company_complete_rehire();

-- Cualquier reactivación de membresía (recontratación o reinvitación) recupera la misma ficha de
-- asistencia: la baja la desactiva y, sin esto, la persona no podría checar al volver.
create function codezero_private.tt_reactivate_employee_on_return() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.active and not old.active then
  update public.tt_employees set active=true where organization_id=new.organization_id and user_id=new.user_id and not active;
 end if;
 return new;
end $$;
create trigger tt_reactivate_employee_on_return after update of active on public.organization_memberships
for each row execute function codezero_private.tt_reactivate_employee_on_return();

revoke all on function public.company_start_rehire(uuid,uuid,uuid,date,text,text),public.company_cancel_rehire(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.company_start_rehire(uuid,uuid,uuid,date,text,text),public.company_cancel_rehire(uuid,uuid,uuid)
 to service_role;
commit;
