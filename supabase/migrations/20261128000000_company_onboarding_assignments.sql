-- Enterprise 860 · bloques 1 (altas masivas) y 3 (licencias reutilizables).
-- 1. La importación masiva lleva número de empleado, sucursal, departamento y fecha de ingreso.
--    Al aceptar la invitación se crea el expediente de asistencia o se vincula la ficha sin correo
--    que ya existía con ese número, sin perder su historial.
-- 2. Las exmiembros no se reinvitan desde la importación: van por Recontratación.
-- 3. Un solo cupo transaccional: miembros + invitaciones vigentes + reservas + fichas sin cuenta.

alter table public.company_import_rows
 add column if not exists employee_number text check (employee_number is null or employee_number ~ '^[A-Za-z0-9_.-]{1,40}$'),
 add column if not exists branch_id uuid references public.tt_branches(id) on delete set null,
 add column if not exists department_id uuid references public.tt_departments(id) on delete set null,
 add column if not exists hired_on date;

-- Cupo único. Las fichas activas sin cuenta ocupan lugar igual que una licencia.
create or replace function public.company_seat_usage(p_org uuid)
returns integer language sql stable set search_path='' as $$
 select (select count(*) from public.organization_memberships where organization_id=p_org and active)::integer+
 (select count(distinct i.email) from public.organization_invitations i where i.organization_id=p_org and i.accepted_at is null and i.revoked_at is null and i.expires_at>now() and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=i.email))::integer+
 (select count(*) from public.company_reserved_seats r where r.organization_id=p_org and r.state in ('reserved','release_pending'))::integer+
 (select count(*) from public.tt_employees e where e.organization_id=p_org and e.active and e.user_id is null)::integer;
$$;

-- Desglose del cupo para la pantalla de licencias.
create function public.company_seat_breakdown(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'members',(select count(*) from public.organization_memberships where organization_id=p_org and active),
  'invitations',(select count(distinct i.email) from public.organization_invitations i where i.organization_id=p_org and i.accepted_at is null and i.revoked_at is null and i.expires_at>now() and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=i.email)),
  'reserved',(select count(*) from public.company_reserved_seats r where r.organization_id=p_org and r.state in ('reserved','release_pending')),
  'withoutAccount',(select count(*) from public.tt_employees e where e.organization_id=p_org and e.active and e.user_id is null));
$$;
revoke all on function public.company_seat_breakdown(uuid) from public,anon,authenticated;
grant execute on function public.company_seat_breakdown(uuid) to service_role;

-- La ficha sin cuenta ya forma parte del uso: solo se suma la nueva.
create or replace function codezero_private.tt_enforce_no_email_capacity() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_limit integer;
begin
 if not new.active or new.user_id is not null then return new;end if;
 if tg_op='UPDATE' and old.active and old.user_id is null then return new;end if;
 if codezero_private.platform_internal_org(new.organization_id) then return new;end if;
 select c.seat_limit into v_limit from public.organization_contracts c
 where c.organization_id=new.organization_id and c.active and c.valid_until>now();
 if v_limit is null then return new;end if;
 perform 1 from public.organizations where id=new.organization_id for update;
 if public.company_seat_usage(new.organization_id)+1>v_limit then raise exception 'SEAT_LIMIT_NO_EMAIL';end if;
 return new;
end $$;

-- Preparación de la importación con asignación completa y bloqueo de exmiembros.
create or replace function public.stage_company_import(p_org uuid, p_actor uuid, p_request uuid, p_fingerprint text, p_file text, p_rows jsonb)
returns uuid language plpgsql set search_path='' as $$
declare b public.company_import_staging;r jsonb;team uuid;manager uuid;privileged boolean;v_branch uuid;v_dept uuid;v_num text;v_hired date;v_numbers text[]:='{}';
begin
 if p_request is null or p_fingerprint !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_rows)<>'array' then raise exception 'INVALID_IMPORT';end if;
 perform 1 from public.organizations where id=p_org and active for update;if not found then raise exception 'FORBIDDEN';end if;
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in ('owner','admin')) into privileged;
 select * into b from public.company_import_staging where organization_id=p_org and actor_id=p_actor and request_id=p_request;
 if b.id is not null then
  if b.fingerprint<>p_fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;
  if not privileged and exists(select 1 from public.company_import_rows x where x.batch_id=b.id and not public.company_can_invite(p_org,p_actor,x.team_id)) then raise exception 'FORBIDDEN';end if;
  return b.id;
 end if;
 if jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'INVALID_IMPORT';end if;
 insert into public.company_import_staging(organization_id,actor_id,request_id,fingerprint,file_name) values(p_org,p_actor,p_request,p_fingerprint,left(p_file,200)) returning * into b;
 for r in select value from jsonb_array_elements(p_rows) loop
  team=null;manager=null;v_branch=null;v_dept=null;v_hired=null;
  v_num=nullif(btrim(coalesce(r->>'employee_number','')),'');
  if nullif(r->>'team','') is not null then select id into team from public.organization_teams where organization_id=p_org and name=r->>'team';if team is null then raise exception 'UNKNOWN_TEAM';end if;end if;
  if not public.company_can_invite(p_org,p_actor,team) or (not privileged and coalesce(r->>'role','learner')<>'learner') then raise exception 'FORBIDDEN';end if;
  if nullif(r->>'reports_to_email','') is not null then
   select m.user_id into manager from public.organization_memberships m where m.organization_id=p_org and m.active and m.role<>'learner' and codezero_private.company_verified_email(m.user_id)=lower(r->>'reports_to_email');
   if manager is null then raise exception 'INVALID_MANAGER';end if;
  end if;
  if exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=r->>'email') then raise exception 'ALREADY_MEMBER';end if;
  if exists(select 1 from public.organization_memberships m where m.organization_id=p_org and not m.active and codezero_private.company_verified_email(m.user_id)=r->>'email') then raise exception 'FORMER_MEMBER';end if;
  if nullif(r->>'branch_code','') is not null then
   select id into v_branch from public.tt_branches where organization_id=p_org and upper(code)=upper(btrim(r->>'branch_code')) and active;
   if v_branch is null then raise exception 'UNKNOWN_BRANCH';end if;
  end if;
  if nullif(r->>'department','') is not null then
   select id into v_dept from public.tt_departments where organization_id=p_org and lower(name)=lower(btrim(r->>'department')) limit 1;
   if v_dept is null then raise exception 'UNKNOWN_DEPARTMENT';end if;
  end if;
  if nullif(r->>'hired_on','') is not null then v_hired=(r->>'hired_on')::date;end if;
  if v_num is not null then
   if v_num=any(v_numbers) then raise exception 'DUPLICATE_EMPLOYEE_NUMBER';end if;
   v_numbers=array_append(v_numbers,v_num);
   if exists(select 1 from public.tt_employees e where e.organization_id=p_org and e.employee_number=v_num and e.user_id is not null) then raise exception 'EMPLOYEE_NUMBER_TAKEN';end if;
  elsif v_branch is not null or v_dept is not null or v_hired is not null then raise exception 'EMPLOYEE_NUMBER_REQUIRED';
  end if;
  insert into public.company_import_rows(batch_id,organization_id,created_by,email,display_name,job_title,role,team_id,reports_to,employee_number,branch_id,department_id,hired_on)
  values(b.id,p_org,p_actor,r->>'email',nullif(r->>'display_name',''),nullif(r->>'job_title',''),coalesce(r->>'role','learner'),team,manager,v_num,v_branch,v_dept,v_hired);
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'import_staged',jsonb_build_object('batch',b.id,'rows',jsonb_array_length(p_rows)));
 return b.id;
end $$;

-- Al aceptar una invitación de la importación: vincula la ficha sin correo o crea el expediente.
-- Nunca bloquea la aceptación: si algo no cuadra, queda en la bitácora para revisarlo.
create function codezero_private.company_apply_import_assignment() returns trigger
language plpgsql security invoker set search_path='' as $$
declare x public.company_import_rows;e public.tt_employees;v_employee uuid;v_mode text;
begin
 if new.accepted_user_id is null or old.accepted_user_id is not distinct from new.accepted_user_id then return new;end if;
 select * into x from public.company_import_rows where invitation_id=new.id and employee_number is not null order by updated_at desc limit 1;
 if x.id is null then return new;end if;
 begin
  if exists(select 1 from public.tt_employees where organization_id=new.organization_id and user_id=new.accepted_user_id) then
   v_mode='already_has_file';
  else
   select * into e from public.tt_employees where organization_id=new.organization_id and employee_number=x.employee_number for update;
   if e.id is not null and e.user_id is null then
    update public.tt_employees set user_id=new.accepted_user_id,active=true,
     branch_id=coalesce(x.branch_id,branch_id),department_id=coalesce(x.department_id,department_id),hired_on=coalesce(hired_on,x.hired_on)
    where id=e.id;
    v_employee=e.id;v_mode='linked';
   elsif e.id is null then
    insert into public.tt_employees(organization_id,user_id,employee_number,display_name,branch_id,department_id,hired_on)
    values(new.organization_id,new.accepted_user_id,x.employee_number,coalesce(nullif(x.display_name,''),nullif(new.invited_name,''),split_part(new.email,'@',1)),x.branch_id,x.department_id,x.hired_on)
    returning id into v_employee;
    v_mode='created';
   else v_mode='number_taken';
   end if;
   if v_employee is not null then
    update public.hr_employee_contracts set tt_employee_id=v_employee where organization_id=new.organization_id and user_id=new.accepted_user_id and tt_employee_id is null;
   end if;
  end if;
 exception when others then v_mode='failed';v_employee=null;
 end;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 values(new.organization_id,x.created_by,new.accepted_user_id,case when v_employee is null then 'onboarding_assignment_skipped' else 'onboarding_assignment_applied' end,
  jsonb_build_object('mode',v_mode,'employee',v_employee,'employeeNumber',x.employee_number,'importRow',x.id));
 return new;
end $$;
create trigger company_apply_import_assignment after update of accepted_user_id on public.organization_invitations
for each row execute function codezero_private.company_apply_import_assignment();
revoke all on function codezero_private.company_apply_import_assignment() from public,anon,authenticated;
