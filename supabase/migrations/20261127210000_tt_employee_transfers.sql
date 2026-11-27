-- Transferencias de personal entre sucursales y departamentos (individuales o en lote de hasta 100),
-- permanentes o temporales, con aprobación y un historial inmutable de asignaciones.
-- Una transferencia no es una baja: no toca membresía, contrato ni rotación.
begin;
create table public.tt_employee_transfers(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 batch_id uuid not null,
 employee_id uuid not null,
 from_branch_id uuid, to_branch_id uuid,
 from_department_id uuid, to_department_id uuid,
 kind text not null check(kind in ('PERMANENT','TEMPORARY')),
 effective_on date not null,
 ends_on date,
 reason text not null check(length(btrim(reason)) between 5 and 500),
 status text not null default 'PENDING' check(status in ('PENDING','APPROVED','REJECTED','CANCELLED','APPLIED','ENDED')),
 requested_by uuid not null,
 decided_by uuid, decided_at timestamptz, decision_comment text check(decision_comment is null or length(decision_comment)<=500),
 sole_admin_self_approval boolean not null default false,
 applied_at timestamptz, ended_at timestamptz, revert_skipped boolean not null default false,
 created_at timestamptz not null default now(),
 check(num_nonnulls(to_branch_id,to_department_id)>0),
 check((kind='TEMPORARY')=(ends_on is not null)),
 check(ends_on is null or ends_on>=effective_on),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,to_branch_id) references public.tt_branches(organization_id,id),
 foreign key(organization_id,to_department_id) references public.tt_departments(organization_id,id)
);
create unique index tt_transfers_one_open on public.tt_employee_transfers(organization_id,employee_id)
 where status in ('PENDING','APPROVED') or (status='APPLIED' and kind='TEMPORARY');
create index tt_transfers_batch_idx on public.tt_employee_transfers(organization_id,batch_id);
create index tt_transfers_due_idx on public.tt_employee_transfers(effective_on) where status='APPROVED';
create index tt_transfers_temp_idx on public.tt_employee_transfers(ends_on) where status='APPLIED' and kind='TEMPORARY';
create index tt_transfers_recent_idx on public.tt_employee_transfers(organization_id,created_at desc);

create table public.tt_employee_assignment_log(
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 employee_id uuid not null,
 from_branch_id uuid, to_branch_id uuid,
 from_department_id uuid, to_department_id uuid,
 transfer_id uuid references public.tt_employee_transfers(id),
 source text not null check(source in ('TRANSFER','TRANSFER_END','DIRECT')),
 changed_at timestamptz not null default clock_timestamp()
);
create index tt_assignment_log_employee_idx on public.tt_employee_assignment_log(organization_id,employee_id,changed_at desc);
create index tt_assignment_log_org_idx on public.tt_employee_assignment_log(organization_id,changed_at desc);

alter table public.tt_employee_transfers enable row level security;
alter table public.tt_employee_assignment_log enable row level security;
revoke all on public.tt_employee_transfers,public.tt_employee_assignment_log from public,anon,authenticated;
grant select,insert,update on public.tt_employee_transfers to service_role;
grant select,insert on public.tt_employee_assignment_log to service_role;

create function codezero_private.tt_append_only() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'APPEND_ONLY:%',tg_table_name using errcode='42501'; end $$;
create trigger tt_assignment_log_append_only before update or delete on public.tt_employee_assignment_log
for each row execute function codezero_private.tt_append_only();

-- Una transferencia solo avanza; lo solicitado (persona, origen, destino, fechas, motivo) no cambia.
create function codezero_private.tt_transfer_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'APPEND_ONLY:tt_employee_transfers' using errcode='42501';end if;
 if (new.organization_id,new.batch_id,new.employee_id,new.from_branch_id,new.to_branch_id,new.from_department_id,
     new.to_department_id,new.kind,new.effective_on,new.ends_on,new.reason,new.requested_by,new.created_at)
   is distinct from (old.organization_id,old.batch_id,old.employee_id,old.from_branch_id,old.to_branch_id,old.from_department_id,
     old.to_department_id,old.kind,old.effective_on,old.ends_on,old.reason,old.requested_by,old.created_at)
  or not ((old.status='PENDING' and new.status in ('APPROVED','REJECTED','CANCELLED'))
   or (old.status='APPROVED' and new.status in ('APPLIED','CANCELLED'))
   or (old.status='APPLIED' and old.kind='TEMPORARY' and new.status='ENDED'))
 then raise exception 'TRANSFER_IMMUTABLE' using errcode='42501';end if;
 return new;
end $$;
create trigger tt_transfer_guard before update or delete on public.tt_employee_transfers
for each row execute function codezero_private.tt_transfer_guard();

-- Todo cambio de sucursal o departamento queda en el historial, venga o no de una transferencia.
create function codezero_private.tt_log_assignment_change() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_transfer uuid:=nullif(current_setting('codezero.transfer_id',true),'')::uuid;
 v_source text:=coalesce(nullif(current_setting('codezero.transfer_source',true),''),'DIRECT');
begin
 if new.branch_id is distinct from old.branch_id or new.department_id is distinct from old.department_id then
  insert into public.tt_employee_assignment_log(organization_id,employee_id,from_branch_id,to_branch_id,
   from_department_id,to_department_id,transfer_id,source)
  values(new.organization_id,new.id,old.branch_id,new.branch_id,old.department_id,new.department_id,
   v_transfer,case when v_transfer is null then 'DIRECT' else v_source end);
 end if;
 return new;
end $$;
create trigger tt_log_assignment_change after update of branch_id,department_id on public.tt_employees
for each row execute function codezero_private.tt_log_assignment_change();

create function codezero_private.tt_local_today(p_org uuid) returns date
language sql stable security invoker set search_path='' as $$
 select (now() at time zone coalesce((select s.default_timezone from public.tt_organization_settings s
  where s.organization_id=p_org),'America/Mexico_City'))::date
$$;

-- Aplica las transferencias aprobadas que ya entraron en vigor y termina las temporales vencidas.
create function codezero_private.tt_apply_due_transfers(p_org uuid default null) returns integer
language plpgsql security invoker set search_path='' as $$
declare t public.tt_employee_transfers; e public.tt_employees; v_count integer:=0;
begin
 for t in select * from public.tt_employee_transfers x where x.status='APPROVED'
  and (p_org is null or x.organization_id=p_org) and x.effective_on<=codezero_private.tt_local_today(x.organization_id)
  order by x.effective_on,x.created_at limit 500 for update skip locked
 loop
  select * into e from public.tt_employees where organization_id=t.organization_id and id=t.employee_id for update;
  if not e.active then
   update public.tt_employee_transfers set status='CANCELLED',decision_comment=coalesce(decision_comment,'Ficha inactiva al entrar en vigor') where id=t.id;
   continue;
  end if;
  perform set_config('codezero.transfer_id',t.id::text,true);
  perform set_config('codezero.transfer_source','TRANSFER',true);
  update public.tt_employees set branch_id=coalesce(t.to_branch_id,branch_id),department_id=coalesce(t.to_department_id,department_id)
  where organization_id=t.organization_id and id=t.employee_id;
  update public.tt_employee_transfers set status='APPLIED',applied_at=now() where id=t.id;
  v_count:=v_count+1;
 end loop;
 for t in select * from public.tt_employee_transfers x where x.status='APPLIED' and x.kind='TEMPORARY'
  and (p_org is null or x.organization_id=p_org) and x.ends_on<codezero_private.tt_local_today(x.organization_id)
  order by x.ends_on,x.created_at limit 500 for update skip locked
 loop
  select * into e from public.tt_employees where organization_id=t.organization_id and id=t.employee_id for update;
  -- Solo se regresa al origen si nadie cambió la asignación durante la temporal.
  if (t.to_branch_id is null or e.branch_id is not distinct from t.to_branch_id)
   and (t.to_department_id is null or e.department_id is not distinct from t.to_department_id) then
   perform set_config('codezero.transfer_id',t.id::text,true);
   perform set_config('codezero.transfer_source','TRANSFER_END',true);
   update public.tt_employees set
    branch_id=case when t.to_branch_id is null then branch_id else t.from_branch_id end,
    department_id=case when t.to_department_id is null then department_id else t.from_department_id end
   where organization_id=t.organization_id and id=t.employee_id;
   update public.tt_employee_transfers set status='ENDED',ended_at=now() where id=t.id;
  else
   update public.tt_employee_transfers set status='ENDED',ended_at=now(),revert_skipped=true where id=t.id;
  end if;
  v_count:=v_count+1;
 end loop;
 perform set_config('codezero.transfer_id','',true);
 perform set_config('codezero.transfer_source','',true);
 return v_count;
end $$;

create function public.tt_request_transfers(p_org uuid,p_actor uuid,p_employees uuid[],p_to_branch uuid,p_to_department uuid,
 p_kind text,p_effective date,p_ends date,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_batch uuid:=gen_random_uuid(); v_today date:=codezero_private.tt_local_today(p_org); e public.tt_employees; v_n integer:=0;
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin','manager') then raise exception 'FORBIDDEN';end if;
 if p_employees is null or cardinality(p_employees) not between 1 and 100
  or cardinality(p_employees)<>(select count(distinct x) from unnest(p_employees) x) then raise exception 'INVALID_BATCH';end if;
 if p_to_branch is null and p_to_department is null then raise exception 'DESTINATION_REQUIRED';end if;
 if p_to_branch is not null and not exists(select 1 from public.tt_branches b where b.organization_id=p_org and b.id=p_to_branch and b.active)
  then raise exception 'INVALID_BRANCH';end if;
 if p_to_department is not null and not exists(select 1 from public.tt_departments d where d.organization_id=p_org and d.id=p_to_department)
  then raise exception 'INVALID_DEPARTMENT';end if;
 if p_kind not in ('PERMANENT','TEMPORARY') then raise exception 'INVALID_KIND';end if;
 if p_effective is null or p_effective<v_today-7 or p_effective>v_today+365 then raise exception 'INVALID_EFFECTIVE_DATE';end if;
 if (p_kind='TEMPORARY')<>(p_ends is not null) or (p_ends is not null and (p_ends<p_effective or p_ends>p_effective+365))
  then raise exception 'INVALID_END_DATE';end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500 then raise exception 'REASON_REQUIRED';end if;
 for e in select * from public.tt_employees where organization_id=p_org and id=any(p_employees) order by id for update loop
  if not e.active then raise exception 'EMPLOYEE_INACTIVE';end if;
  if (p_to_branch is null or e.branch_id is not distinct from p_to_branch)
   and (p_to_department is null or e.department_id is not distinct from p_to_department) then raise exception 'SAME_ASSIGNMENT';end if;
  insert into public.tt_employee_transfers(organization_id,batch_id,employee_id,from_branch_id,to_branch_id,from_department_id,
   to_department_id,kind,effective_on,ends_on,reason,requested_by)
  values(p_org,v_batch,e.id,e.branch_id,p_to_branch,e.department_id,p_to_department,p_kind,p_effective,p_ends,btrim(p_reason),p_actor);
  v_n:=v_n+1;
 end loop;
 if v_n<>cardinality(p_employees) then raise exception 'UNKNOWN_EMPLOYEE';end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,p_actor,'transfer_requested',jsonb_build_object('batch',v_batch,'employees',v_n,'kind',p_kind,'effective',p_effective));
 return jsonb_build_object('batchId',v_batch,'count',v_n);
exception when unique_violation then raise exception 'TRANSFER_OPEN';
end $$;

-- Decide un lote completo. Aprueba un responsable o administrador distinto de quien lo pidió;
-- si la empresa solo tiene una persona con ese rol, puede aprobar lo suyo y queda marcado.
create function public.tt_decide_transfers(p_org uuid,p_actor uuid,p_batch uuid,p_decision text,p_comment text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_requester uuid; v_pending integer; v_self boolean; v_admins integer; v_applied integer:=0;
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin') then raise exception 'FORBIDDEN';end if;
 if p_decision not in ('APPROVE','REJECT','CANCEL') then raise exception 'INVALID_DECISION';end if;
 if p_comment is not null and length(p_comment)>500 then raise exception 'COMMENT_TOO_LONG';end if;
 if p_decision='REJECT' and (p_comment is null or length(btrim(p_comment))<5) then raise exception 'COMMENT_REQUIRED';end if;
 perform 1 from public.tt_employee_transfers where organization_id=p_org and batch_id=p_batch for update;
 select min(requested_by::text)::uuid,count(*) filter (where status='PENDING') into v_requester,v_pending
 from public.tt_employee_transfers where organization_id=p_org and batch_id=p_batch;
 if v_requester is null then raise exception 'NOT_FOUND';end if;
 if p_decision='CANCEL' then
  update public.tt_employee_transfers set status='CANCELLED',decided_by=coalesce(decided_by,p_actor),decided_at=coalesce(decided_at,now()),
   decision_comment=coalesce(btrim(p_comment),decision_comment)
  where organization_id=p_org and batch_id=p_batch and status in ('PENDING','APPROVED');
  get diagnostics v_pending=row_count;
  if v_pending=0 then raise exception 'NOT_CANCELLABLE';end if;
 else
  if v_pending=0 then raise exception 'ALREADY_DECIDED';end if;
  v_self:=v_requester=p_actor;
  select count(*) into v_admins from public.organization_memberships m where m.organization_id=p_org and m.active and m.role in ('owner','admin');
  if p_decision='APPROVE' and v_self and v_admins>1 then raise exception 'SELF_APPROVAL_FORBIDDEN';end if;
  update public.tt_employee_transfers set status=case when p_decision='APPROVE' then 'APPROVED' else 'REJECTED' end,
   decided_by=p_actor,decided_at=now(),decision_comment=nullif(btrim(coalesce(p_comment,'')),''),
   sole_admin_self_approval=(p_decision='APPROVE' and v_self)
  where organization_id=p_org and batch_id=p_batch and status='PENDING';
  if p_decision='APPROVE' then v_applied:=codezero_private.tt_apply_due_transfers(p_org);end if;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,p_actor,'transfer_'||lower(p_decision),jsonb_build_object('batch',p_batch,'selfApproval',coalesce(v_self,false) and p_decision='APPROVE'));
 return jsonb_build_object('batchId',p_batch,'decision',p_decision,'applied',v_applied);
end $$;

revoke all on function public.tt_request_transfers(uuid,uuid,uuid[],uuid,uuid,text,date,date,text),
 public.tt_decide_transfers(uuid,uuid,uuid,text,text),codezero_private.tt_apply_due_transfers(uuid) from public,anon,authenticated;
grant execute on function public.tt_request_transfers(uuid,uuid,uuid[],uuid,uuid,text,date,date,text),
 public.tt_decide_transfers(uuid,uuid,uuid,text,text) to service_role;
-- Programadas y temporales vencidas se procesan cada 15 minutos.
do $cron$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('garciloga-tt-transfers','*/15 * * * *','select codezero_private.tt_apply_due_transfers();');
 end if;
end $cron$;
commit;
