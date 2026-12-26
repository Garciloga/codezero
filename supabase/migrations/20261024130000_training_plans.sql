-- Bloque 3 · B3.2 · Planes de formación: actividades del catálogo, responsable, plazo y personas.
-- Additive. Aplicar un plan crea asignaciones normales (learning_assignments), así el avance, los
-- avisos y los reportes existentes las ven sin cambios. No evalúa desempeño ni decide ascensos.

create table public.training_plans(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 120),
 objective text not null check(length(objective) between 10 and 1500),
 owner_id uuid not null,
 due_date date not null,
 state text not null default 'draft' check(state in('draft','active','closed')),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,owner_id) references public.organization_memberships(organization_id,user_id)
);
create index training_plans_org on public.training_plans(organization_id,state,due_date);

create table public.training_plan_items(
 plan_id uuid not null references public.training_plans(id) on delete cascade,
 activity_id bigint not null references public.learning_activity_catalog(id),
 position integer not null check(position between 1 and 50),
 primary key(plan_id,activity_id),
 unique(plan_id,position)
);

create table public.training_plan_targets(
 plan_id uuid not null references public.training_plans(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 added_by uuid not null references public.profiles(id),
 added_at timestamptz not null default now(),
 primary key(plan_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

alter table public.learning_assignments add column if not exists training_plan_id uuid references public.training_plans(id) on delete set null;
create index if not exists learning_assignments_plan on public.learning_assignments(training_plan_id) where training_plan_id is not null;

alter table public.training_plans enable row level security;
alter table public.training_plan_items enable row level security;
alter table public.training_plan_targets enable row level security;
revoke all on public.training_plans,public.training_plan_items,public.training_plan_targets from public,anon,authenticated;
grant all on public.training_plans,public.training_plan_items,public.training_plan_targets to service_role;

-- Quién gestiona planes: owner/admin/manager/supervisor activos de la organización.
create function codezero_private.can_manage_training(p_org uuid,p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and p.status='active' and m.role in('owner','admin','manager','supervisor'))
$$;
revoke all on function codezero_private.can_manage_training(uuid,uuid) from public,anon,authenticated;
grant execute on function codezero_private.can_manage_training(uuid,uuid) to service_role;

-- Guardar plan en borrador: datos, actividades y personas en una sola transacción.
-- Cada persona debe ser visible y gestionable para quien guarda (organization_access.can_manage).
create function public.save_training_plan(p_org uuid,p_actor uuid,p_plan uuid,p_name text,p_objective text,p_owner uuid,p_due date,p_activities bigint[],p_targets uuid[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare plan_id uuid:=p_plan; i integer; t uuid;
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_due is null or p_due<(now() at time zone 'America/Mexico_City')::date then raise exception 'INVALID_DUE'; end if;
 if p_activities is null or cardinality(p_activities) not between 1 and 50 or (select count(distinct x) from unnest(p_activities) x)<>cardinality(p_activities) then raise exception 'INVALID_ACTIVITIES'; end if;
 if p_targets is null or cardinality(p_targets)>500 then raise exception 'INVALID_TARGETS'; end if;
 if not codezero_private.can_manage_training(p_org,p_owner) then raise exception 'INVALID_OWNER'; end if;
 if exists(select 1 from unnest(p_activities) x where not exists(select 1 from public.learning_activity_catalog c where c.id=x and c.active)) then raise exception 'INVALID_ACTIVITIES'; end if;
 foreach t in array p_targets loop
  if not exists(select 1 from codezero_private.organization_access v join public.organization_memberships m on m.organization_id=v.organization_id and m.user_id=v.target_id and m.active
   where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=t and v.can_manage) then raise exception 'FORBIDDEN_TARGET'; end if;
 end loop;
 if plan_id is null then
  insert into public.training_plans(organization_id,name,objective,owner_id,due_date,created_by) values(p_org,p_name,p_objective,p_owner,p_due,p_actor) returning id into plan_id;
 else
  update public.training_plans set name=p_name,objective=p_objective,owner_id=p_owner,due_date=p_due,updated_at=now()
  where id=plan_id and organization_id=p_org and state='draft';
  if not found then raise exception 'NOT_EDITABLE'; end if;
  with gone as (delete from public.training_plan_items it where it.plan_id=p_plan returning 1)
  select count(*) into i from gone;
  with gone as (delete from public.training_plan_targets tt where tt.plan_id=p_plan returning 1)
  select count(*) into i from gone;
 end if;
 for i in 1..cardinality(p_activities) loop
  insert into public.training_plan_items(plan_id,activity_id,position) values(plan_id,p_activities[i],i);
 end loop;
 insert into public.training_plan_targets(plan_id,organization_id,user_id,added_by) select plan_id,p_org,x,p_actor from unnest(p_targets) x on conflict do nothing;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'training_plan_saved',jsonb_build_object('plan',plan_id,'activities',cardinality(p_activities),'targets',cardinality(p_targets)));
 return plan_id;
end $$;

-- Activar: crea las asignaciones con plazo (23:59 hora de CDMX). Idempotente: una asignación ya
-- existente conserva su plazo más cercano y no se duplica. Reaplicar tras agregar personas es seguro.
create function public.activate_training_plan(p_org uuid,p_actor uuid,p_plan uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare p public.training_plans; due timestamptz; created integer:=0; n integer;
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into p from public.training_plans where id=p_plan and organization_id=p_org for update;
 if p.id is null then raise exception 'NOT_FOUND'; end if;
 if p.state not in('draft','active') then raise exception 'CLOSED'; end if;
 if not exists(select 1 from public.training_plan_targets where plan_id=p.id) then raise exception 'NO_TARGETS'; end if;
 due:=(p.due_date::text||' 23:59:59')::timestamp at time zone 'America/Mexico_City';
 -- Re-check visibility at activation: memberships or reporting lines may have changed since saving.
 if exists(select 1 from public.training_plan_targets t where t.plan_id=p.id and not exists(select 1 from codezero_private.organization_access v
   where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=t.user_id and v.can_manage)) then raise exception 'FORBIDDEN_TARGET'; end if;
 insert into public.learning_assignments(organization_id,user_id,activity_key,activity_type,activity_id,title,competency,due_at,assigned_by,training_plan_id)
 select p_org,t.user_id,'route_unit:'||c.id::text,'route_unit',c.id,c.title,c.competencies[1],due,p_actor,p.id
 from public.training_plan_targets t join public.training_plan_items i on i.plan_id=t.plan_id join public.learning_activity_catalog c on c.id=i.activity_id
 join public.organization_memberships m on m.organization_id=p_org and m.user_id=t.user_id and m.active
 where t.plan_id=p.id
 on conflict(organization_id,user_id,activity_key) do update set due_at=least(coalesce(public.learning_assignments.due_at,excluded.due_at),excluded.due_at),
  training_plan_id=coalesce(public.learning_assignments.training_plan_id,excluded.training_plan_id);
 get diagnostics n=row_count; created:=n;
 update public.training_plans set state='active',updated_at=now() where id=p.id;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'training_plan_activated',jsonb_build_object('plan',p.id,'assignments',created,'due',due));
 return created;
end $$;

create function public.close_training_plan(p_org uuid,p_actor uuid,p_plan uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 update public.training_plans set state='closed',updated_at=now() where id=p_plan and organization_id=p_org and state='active';
 if not found then raise exception 'INVALID_TRANSITION'; end if;
 -- Cerrar no borra asignaciones ni evidencia: solo deja de aceptar cambios.
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'training_plan_closed',jsonb_build_object('plan',p_plan));
end $$;

revoke all on function public.save_training_plan(uuid,uuid,uuid,text,text,uuid,date,bigint[],uuid[]),public.activate_training_plan(uuid,uuid,uuid),public.close_training_plan(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.save_training_plan(uuid,uuid,uuid,text,text,uuid,date,bigint[],uuid[]),public.activate_training_plan(uuid,uuid,uuid),public.close_training_plan(uuid,uuid,uuid) to service_role;
