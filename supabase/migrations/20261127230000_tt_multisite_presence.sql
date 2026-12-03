-- Presencia multicentro: políticas jerárquicas (persona > departamento > empresa) con varios centros
-- autorizados. Sin política aplica el comportamiento previo (sucursal base de la ficha).
-- El centro de cada checada lo determina el servidor a partir del QR rotativo de la estación,
-- nunca un campo enviado por el navegador. Cada cambio de política queda en un historial inmutable.
begin;
create table public.tt_presence_policies(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 scope text not null check(scope in ('ORGANIZATION','DEPARTMENT','EMPLOYEE')),
 department_id uuid,
 employee_id uuid,
 mode text not null check(mode in ('REQUIRED','NOT_REQUIRED')),
 authorized_branch_ids uuid[] not null default '{}' check(cardinality(authorized_branch_ids)<=50),
 updated_by uuid not null,
 updated_at timestamptz not null default now(),
 check((scope='ORGANIZATION' and department_id is null and employee_id is null)
  or (scope='DEPARTMENT' and department_id is not null and employee_id is null)
  or (scope='EMPLOYEE' and employee_id is not null and department_id is null)),
 check(mode='NOT_REQUIRED' or cardinality(authorized_branch_ids)>=1),
 foreign key(organization_id,department_id) references public.tt_departments(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id)
);
create unique index tt_presence_policy_org_uq on public.tt_presence_policies(organization_id) where scope='ORGANIZATION';
create unique index tt_presence_policy_dept_uq on public.tt_presence_policies(organization_id,department_id) where scope='DEPARTMENT';
create unique index tt_presence_policy_emp_uq on public.tt_presence_policies(organization_id,employee_id) where scope='EMPLOYEE';

create table public.tt_presence_policy_history(
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 scope text not null, department_id uuid, employee_id uuid,
 action text not null check(action in ('SET','CLEARED')),
 mode text, authorized_branch_ids uuid[],
 previous_mode text, previous_branch_ids uuid[],
 changed_by uuid not null,
 changed_at timestamptz not null default clock_timestamp()
);
create index tt_presence_policy_history_idx on public.tt_presence_policy_history(organization_id,changed_at desc);
create trigger tt_presence_policy_history_append_only before update or delete on public.tt_presence_policy_history
for each row execute function codezero_private.tt_append_only();

alter table public.tt_presence_policies enable row level security;
alter table public.tt_presence_policy_history enable row level security;
revoke all on public.tt_presence_policies,public.tt_presence_policy_history from public,anon,authenticated;
grant select,insert,update,delete on public.tt_presence_policies to service_role;
grant select,insert on public.tt_presence_policy_history to service_role;

create function public.tt_set_presence_policy(p_org uuid,p_actor uuid,p_scope text,p_target uuid,p_mode text,p_branches uuid[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_old public.tt_presence_policies; v_branches uuid[]; v_bad integer; v_id uuid;
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin') then raise exception 'FORBIDDEN';end if;
 if p_scope not in ('ORGANIZATION','DEPARTMENT','EMPLOYEE') then raise exception 'INVALID_SCOPE';end if;
 if (p_scope='ORGANIZATION')<>(p_target is null) then raise exception 'INVALID_TARGET';end if;
 if p_scope='DEPARTMENT' and not exists(select 1 from public.tt_departments d where d.organization_id=p_org and d.id=p_target)
  then raise exception 'INVALID_TARGET';end if;
 if p_scope='EMPLOYEE' and not exists(select 1 from public.tt_employees e where e.organization_id=p_org and e.id=p_target and e.active)
  then raise exception 'INVALID_TARGET';end if;
 if p_mode not in ('REQUIRED','NOT_REQUIRED') then raise exception 'INVALID_MODE';end if;
 select coalesce(array_agg(distinct b order by b),'{}') into v_branches from unnest(coalesce(p_branches,'{}')) b;
 if cardinality(v_branches)>50 then raise exception 'TOO_MANY_BRANCHES';end if;
 if p_mode='REQUIRED' and cardinality(v_branches)=0 then raise exception 'BRANCHES_REQUIRED';end if;
 select count(*) into v_bad from unnest(v_branches) b where not exists(
  select 1 from public.tt_branches x where x.organization_id=p_org and x.id=b and x.active);
 if v_bad>0 then raise exception 'INVALID_BRANCH';end if;
 -- Exigir presencia en un centro que no la tiene configurada bloquearía todas sus entradas.
 if p_mode='REQUIRED' and exists(select 1 from unnest(v_branches) b where not exists(
  select 1 from public.tt_presence_settings s where s.organization_id=p_org and s.branch_id=b and s.enabled))
  then raise exception 'BRANCH_PRESENCE_NOT_CONFIGURED';end if;
 select * into v_old from public.tt_presence_policies p where p.organization_id=p_org and p.scope=p_scope
  and p.department_id is not distinct from case when p_scope='DEPARTMENT' then p_target end
  and p.employee_id is not distinct from case when p_scope='EMPLOYEE' then p_target end for update;
 if v_old.id is null then
  insert into public.tt_presence_policies(organization_id,scope,department_id,employee_id,mode,authorized_branch_ids,updated_by)
  values(p_org,p_scope,case when p_scope='DEPARTMENT' then p_target end,case when p_scope='EMPLOYEE' then p_target end,
   p_mode,v_branches,p_actor) returning id into v_id;
 else
  update public.tt_presence_policies set mode=p_mode,authorized_branch_ids=v_branches,updated_by=p_actor,updated_at=now()
  where id=v_old.id returning id into v_id;
 end if;
 insert into public.tt_presence_policy_history(organization_id,scope,department_id,employee_id,action,mode,authorized_branch_ids,
  previous_mode,previous_branch_ids,changed_by)
 values(p_org,p_scope,case when p_scope='DEPARTMENT' then p_target end,case when p_scope='EMPLOYEE' then p_target end,
  'SET',p_mode,v_branches,v_old.mode,v_old.authorized_branch_ids,p_actor);
 return jsonb_build_object('id',v_id,'mode',p_mode,'branches',cardinality(v_branches));
end $$;

create function public.tt_clear_presence_policy(p_org uuid,p_actor uuid,p_scope text,p_target uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare v_old public.tt_presence_policies;
begin
 if coalesce(codezero_private.tt_role(p_org,p_actor),'') not in ('owner','admin') then raise exception 'FORBIDDEN';end if;
 select * into v_old from public.tt_presence_policies p where p.organization_id=p_org and p.scope=p_scope
  and p.department_id is not distinct from case when p_scope='DEPARTMENT' then p_target end
  and p.employee_id is not distinct from case when p_scope='EMPLOYEE' then p_target end for update;
 if v_old.id is null then raise exception 'NOT_FOUND';end if;
 delete from public.tt_presence_policies where id=v_old.id;
 insert into public.tt_presence_policy_history(organization_id,scope,department_id,employee_id,action,previous_mode,previous_branch_ids,changed_by)
 values(p_org,v_old.scope,v_old.department_id,v_old.employee_id,'CLEARED',v_old.mode,v_old.authorized_branch_ids,p_actor);
end $$;

-- Política efectiva de una persona: la suya, si no la de su departamento, si no la de la empresa.
-- null = sin política multicentro (se usa la sucursal base, como antes).
create function public.tt_resolve_presence_policy(p_org uuid,p_employee uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('source',p.scope,'mode',p.mode,'authorizedBranchIds',to_jsonb(p.authorized_branch_ids))
 from public.tt_employees e
 join public.tt_presence_policies p on p.organization_id=e.organization_id
  and ((p.scope='EMPLOYEE' and p.employee_id=e.id)
   or (p.scope='DEPARTMENT' and p.department_id=e.department_id)
   or p.scope='ORGANIZATION')
 where e.organization_id=p_org and e.id=p_employee
 order by case p.scope when 'EMPLOYEE' then 1 when 'DEPARTMENT' then 2 else 3 end
 limit 1
$$;

revoke all on function public.tt_set_presence_policy(uuid,uuid,text,uuid,text,uuid[]),public.tt_clear_presence_policy(uuid,uuid,text,uuid),
 public.tt_resolve_presence_policy(uuid,uuid) from public,anon,authenticated;
grant execute on function public.tt_set_presence_policy(uuid,uuid,text,uuid,text,uuid[]),public.tt_clear_presence_policy(uuid,uuid,text,uuid),
 public.tt_resolve_presence_policy(uuid,uuid) to service_role;
commit;
