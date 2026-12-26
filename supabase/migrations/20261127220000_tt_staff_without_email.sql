-- Personal sin correo: fichas de asistencia sin cuenta (user_id nulo) que checan en un quiosco
-- operado por un responsable, identificándose con su número de empleado y un PIN personal.
-- Incluye alta masiva, vinculación posterior a una cuenta y el cupo contractual.
begin;
create table public.tt_employee_kiosk_pins(
 organization_id uuid not null,
 employee_id uuid not null,
 pin_hash text not null,
 failed_attempts smallint not null default 0 check(failed_attempts between 0 and 100),
 locked_until timestamptz,
 set_by uuid not null,
 set_at timestamptz not null default now(),
 last_used_at timestamptz,
 primary key(organization_id,employee_id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade
);
alter table public.tt_employee_kiosk_pins enable row level security;
revoke all on public.tt_employee_kiosk_pins from public,anon,authenticated;
grant select,insert,update,delete on public.tt_employee_kiosk_pins to service_role;

-- El PIN se elige o cambia por un responsable o administrador; se guarda solo su hash (bcrypt).
create function public.tt_set_kiosk_pin(p_org uuid,p_actor uuid,p_employee uuid,p_pin text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin') then raise exception 'FORBIDDEN';end if;
 if p_pin is null or p_pin !~ '^[0-9]{6}$' or p_pin ~ '^(.)\1{5}$' or p_pin in ('123456','654321','012345','543210','123123','121212')
  then raise exception 'WEAK_PIN';end if;
 if not exists(select 1 from public.tt_employees e where e.organization_id=p_org and e.id=p_employee and e.active)
  then raise exception 'NOT_FOUND';end if;
 insert into public.tt_employee_kiosk_pins(organization_id,employee_id,pin_hash,set_by)
 values(p_org,p_employee,extensions.crypt(p_pin,extensions.gen_salt('bf',8)),p_actor)
 on conflict(organization_id,employee_id) do update set pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null,
  set_by=excluded.set_by,set_at=now();
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,p_actor,'kiosk_pin_set',jsonb_build_object('employee',p_employee));
end $$;

-- Verifica número + PIN en un quiosco operado por un responsable de la empresa. Nunca lanza
-- excepción en un intento fallido (para conservar el conteo) ni revela si el número existe.
create function public.tt_verify_kiosk_pin(p_org uuid,p_operator uuid,p_employee_number text,p_pin text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_employee uuid; v_name text; k public.tt_employee_kiosk_pins;
begin
 if coalesce(codezero_private.tt_role(p_org,p_operator),'') not in ('owner','admin','manager','supervisor') then
  return jsonb_build_object('ok',false,'reason','FORBIDDEN');end if;
 if p_employee_number is null or p_pin is null or p_pin !~ '^[0-9]{6}$' then return jsonb_build_object('ok',false,'reason','KIOSK_PIN_INVALID');end if;
 select e.id,e.display_name into v_employee,v_name from public.tt_employees e
 where e.organization_id=p_org and e.employee_number=btrim(p_employee_number) and e.active;
 if v_employee is null then
  perform extensions.crypt(p_pin,extensions.gen_salt('bf',8));
  return jsonb_build_object('ok',false,'reason','KIOSK_PIN_INVALID');
 end if;
 select * into k from public.tt_employee_kiosk_pins where organization_id=p_org and employee_id=v_employee for update;
 if not found then
  perform extensions.crypt(p_pin,extensions.gen_salt('bf',8));
  return jsonb_build_object('ok',false,'reason','KIOSK_PIN_INVALID');
 end if;
 if k.locked_until is not null and k.locked_until>now() then return jsonb_build_object('ok',false,'reason','KIOSK_PIN_LOCKED');end if;
 if extensions.crypt(p_pin,k.pin_hash)<>k.pin_hash then
  update public.tt_employee_kiosk_pins set failed_attempts=failed_attempts+1,
   locked_until=case when failed_attempts+1>=5 then now()+interval '15 minutes' else null end
  where organization_id=p_org and employee_id=v_employee;
  return jsonb_build_object('ok',false,'reason',case when k.failed_attempts+1>=5 then 'KIOSK_PIN_LOCKED' else 'KIOSK_PIN_INVALID' end);
 end if;
 update public.tt_employee_kiosk_pins set failed_attempts=0,locked_until=null,last_used_at=now()
 where organization_id=p_org and employee_id=v_employee;
 return jsonb_build_object('ok',true,'employeeId',v_employee,'displayName',v_name);
end $$;

-- Cupo contractual: cada ficha activa sin cuenta ocupa un lugar además de las licencias usadas.
create function codezero_private.tt_enforce_no_email_capacity() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_limit integer; v_unlinked integer;
begin
 if not new.active or new.user_id is not null then return new;end if;
 if tg_op='UPDATE' and old.active and old.user_id is null then return new;end if;
 if codezero_private.platform_internal_org(new.organization_id) then return new;end if;
 select c.seat_limit into v_limit from public.organization_contracts c
 where c.organization_id=new.organization_id and c.active and c.valid_until>now();
 if v_limit is null then return new;end if;
 perform 1 from public.organizations where id=new.organization_id for update;
 select count(*) into v_unlinked from public.tt_employees e
 where e.organization_id=new.organization_id and e.active and e.user_id is null and e.id<>new.id;
 if v_unlinked+1+public.company_seat_usage(new.organization_id)>v_limit then raise exception 'SEAT_LIMIT_NO_EMAIL';end if;
 return new;
end $$;
create trigger tt_enforce_no_email_capacity before insert or update of active,user_id on public.tt_employees
for each row execute function codezero_private.tt_enforce_no_email_capacity();

-- Alta masiva de fichas sin correo (hasta 1000 filas, todo o nada).
create function public.tt_import_staff_without_email(p_org uuid,p_actor uuid,p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb; v_branch uuid; v_dept uuid; v_n integer:=0; v_numbers text[]:=array[]::text[]; v_num text; v_name text;
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin') then raise exception 'FORBIDDEN';end if;
 if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 1000 then raise exception 'INVALID_BATCH';end if;
 for r in select value from jsonb_array_elements(p_rows) loop
  v_num:=btrim(coalesce(r->>'employeeNumber',''));v_name:=btrim(coalesce(r->>'displayName',''));
  if v_num !~ '^[A-Za-z0-9_.-]{1,40}$' or length(v_name) not between 2 and 120 then raise exception 'INVALID_ROW:%',v_n+1;end if;
  if v_num=any(v_numbers) then raise exception 'DUPLICATE_IN_FILE:%',v_num;end if;
  v_numbers:=array_append(v_numbers,v_num);
  v_branch:=null;v_dept:=null;
  if nullif(btrim(coalesce(r->>'branchCode','')),'') is not null then
   select id into v_branch from public.tt_branches where organization_id=p_org and code=btrim(r->>'branchCode') and active;
   if v_branch is null then raise exception 'UNKNOWN_BRANCH:%',btrim(r->>'branchCode');end if;
  end if;
  if nullif(btrim(coalesce(r->>'department','')),'') is not null then
   select id into v_dept from public.tt_departments where organization_id=p_org and lower(name)=lower(btrim(r->>'department')) limit 1;
   if v_dept is null then raise exception 'UNKNOWN_DEPARTMENT:%',btrim(r->>'department');end if;
  end if;
  insert into public.tt_employees(organization_id,employee_number,display_name,branch_id,department_id,hired_on)
  values(p_org,v_num,v_name,v_branch,v_dept,nullif(r->>'hiredOn','')::date);
  v_n:=v_n+1;
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,p_actor,'staff_without_email_imported',jsonb_build_object('rows',v_n));
 return jsonb_build_object('created',v_n);
exception
 when unique_violation then raise exception 'EMPLOYEE_NUMBER_EXISTS';
 when invalid_datetime_format or datetime_field_overflow then raise exception 'INVALID_DATE';
end $$;

-- Vincula una ficha sin cuenta con la cuenta de un miembro activo; conserva todo su historial.
create function public.tt_link_employee_account(p_org uuid,p_actor uuid,p_employee uuid,p_user uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare e public.tt_employees;
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin') then raise exception 'FORBIDDEN';end if;
 select * into e from public.tt_employees where organization_id=p_org and id=p_employee for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if e.user_id is not null then raise exception 'ALREADY_LINKED';end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active)
  then raise exception 'NOT_A_MEMBER';end if;
 if exists(select 1 from public.tt_employees x where x.organization_id=p_org and x.user_id=p_user) then raise exception 'ACCOUNT_HAS_EMPLOYEE';end if;
 update public.tt_employees set user_id=p_user where organization_id=p_org and id=p_employee;
 update public.hr_employee_contracts set tt_employee_id=p_employee where organization_id=p_org and user_id=p_user and tt_employee_id is null;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
 values(p_org,p_actor,p_user,'employee_account_linked',jsonb_build_object('employee',p_employee,'employeeNumber',e.employee_number));
end $$;

revoke all on function public.tt_set_kiosk_pin(uuid,uuid,uuid,text),public.tt_verify_kiosk_pin(uuid,uuid,text,text),
 public.tt_import_staff_without_email(uuid,uuid,jsonb),public.tt_link_employee_account(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.tt_set_kiosk_pin(uuid,uuid,uuid,text),public.tt_verify_kiosk_pin(uuid,uuid,text,text),
 public.tt_import_staff_without_email(uuid,uuid,jsonb),public.tt_link_employee_account(uuid,uuid,uuid,uuid) to service_role;
commit;
