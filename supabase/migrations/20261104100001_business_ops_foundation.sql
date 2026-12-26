-- Garciloga Business Operations (Frente 1) · fundamentos + seis módulos.
-- Ámbito propio: todas las tablas y funciones usan el prefijo business_ops_.
-- No altera tablas compartidas. Lee organizations / organization_memberships sólo
-- mediante funciones security definer acotadas a la membresía del usuario autenticado.
-- La autoridad (organización, rol) SIEMPRE se resuelve aquí con auth.uid(); nunca desde el cliente.

-- ───────────────────────── Contexto y permisos ─────────────────────────
create or replace function public.business_ops_role(p_org uuid) returns text
language sql stable security definer set search_path='' as $$
 select m.role from public.organization_memberships m
 join public.organizations o on o.id=m.organization_id and o.active
 where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active
$$;
create or replace function public.business_ops_is_lead(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(public.business_ops_role(p_org) in ('owner','admin','manager','supervisor'),false)
$$;
create or replace function public.business_ops_is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(public.business_ops_role(p_org) in ('owner','admin'),false)
$$;
-- Valida que p_user pertenezca a la organización. Sólo responde a miembros de esa organización.
create or replace function public.business_ops_is_member_of(p_org uuid,p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.business_ops_role(p_org) is not null and exists(
  select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active)
$$;

-- Directorio mínimo para asignar responsables (nombre visible, rol, puesto). Sin email ni datos personales.
-- Sólo devuelve miembros activos de una organización a la que pertenece el solicitante.
create or replace function public.business_ops_directory(p_org uuid) returns table(user_id uuid,display_name text,role text,position_key text)
language sql stable security definer set search_path='' as $$
 select m.user_id,m.display_name,m.role,m.learning_position_key from public.organization_memberships m
 where m.organization_id=p_org and m.active and public.business_ops_role(p_org) is not null order by m.display_name
$$;

-- ───────────────────────── Auditoría, eventos, notificaciones ─────────────────────────
create table public.business_ops_audit (
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid, resource_type text not null, resource_id uuid not null,
 action text not null, from_status text, to_status text,
 created_at timestamptz not null default now()
);
create index business_ops_audit_resource_idx on public.business_ops_audit(organization_id,resource_type,resource_id,created_at);

-- Outbox local con el formato del Contrato Compartido V1. NO es un bus compartido.
create table public.business_ops_events (
 id uuid primary key default gen_random_uuid(),
 schema_version int not null default 1 check(schema_version=1),
 event_type text not null check(event_type in ('handoff.completed','operations.task.completed','knowledge.article.published','onboarding.completed','coverage.risk.detected')),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 resource_type text not null, resource_id uuid not null,
 occurred_at timestamptz not null default now(),
 payload jsonb not null default '{}'::jsonb check(jsonb_typeof(payload)='object')
);
create index business_ops_events_org_idx on public.business_ops_events(organization_id,occurred_at desc);

create table public.business_ops_notifications (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 recipient_id uuid not null, kind text not null check(kind ~ '^[a-z_.]{3,48}$'),
 resource_type text not null, resource_id uuid not null,
 title text not null check(length(title) between 1 and 200),
 dedupe_day date not null default current_date,
 read_at timestamptz, created_at timestamptz not null default now()
);
create unique index business_ops_notifications_dedupe on public.business_ops_notifications(recipient_id,kind,resource_id,dedupe_day);
create index business_ops_notifications_inbox on public.business_ops_notifications(organization_id,recipient_id,created_at desc);

create or replace function public.business_ops_emit(p_org uuid,p_type text,p_rtype text,p_rid uuid,p_payload jsonb default '{}'::jsonb) returns void
language sql security definer set search_path='' as $$
 insert into public.business_ops_events(organization_id,event_type,resource_type,resource_id,payload) values(p_org,p_type,p_rtype,p_rid,coalesce(p_payload,'{}'::jsonb))
$$;
create or replace function public.business_ops_notify(p_org uuid,p_to uuid,p_kind text,p_rtype text,p_rid uuid,p_title text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_to is null or p_to is not distinct from (select auth.uid()) then return; end if;
 insert into public.business_ops_notifications(organization_id,recipient_id,kind,resource_type,resource_id,title)
 values(p_org,p_to,p_kind,p_rtype,p_rid,left(p_title,200)) on conflict do nothing;
end $$;
revoke all on function public.business_ops_emit(uuid,text,text,uuid,jsonb),public.business_ops_notify(uuid,uuid,text,text,uuid,text) from public,anon,authenticated;

create or replace function public.business_ops_audit_trg() returns trigger
language plpgsql security definer set search_path='' as $$
declare r jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end; o jsonb:=case when tg_op='INSERT' then null else to_jsonb(old) end;
begin
 if tg_op='UPDATE' and (o->>'status') is not distinct from (r->>'status') and tg_argv[0]='status_only' then return null; end if;
 insert into public.business_ops_audit(organization_id,actor_id,resource_type,resource_id,action,from_status,to_status)
 values((r->>'organization_id')::uuid,(select auth.uid()),tg_table_name,(r->>'id')::uuid,lower(tg_op),o->>'status',r->>'status');
 return null;
end $$;

create or replace function public.business_ops_touch() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.created_by:=coalesce((select auth.uid()),new.created_by);
 else
  if new.organization_id<>old.organization_id or new.created_by is distinct from old.created_by then raise exception 'IMMUTABLE_FIELD'; end if;
  new.created_at:=old.created_at;
 end if;
 new.updated_at:=now();
 return new;
end $$;

-- ───────────────────────── Configuración por organización ─────────────────────────
create table public.business_ops_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 overload_threshold int not null default 12 check(overload_threshold between 1 and 200),
 due_soon_days int not null default 3 check(due_soon_days between 1 and 30),
 updated_at timestamptz not null default now()
);

-- ───────────────────────── F1.1 Handoff ─────────────────────────
create table public.business_ops_handoffs (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check(length(title) between 3 and 160),
 client_ref text check(length(client_ref)<=160),
 from_department text check(length(from_department)<=80), to_department text check(length(to_department)<=80),
 from_user uuid not null, to_user uuid not null check(to_user<>from_user),
 history_summary text not null default '' check(length(history_summary)<=8000),
 due_at timestamptz,
 status text not null default 'draft' check(status in ('draft','sent','accepted','rejected','incomplete','closed','cancelled')),
 response_note text check(length(response_note)<=2000),
 sent_at timestamptz, received_at timestamptz, closed_at timestamptz,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id)
);
create index business_ops_handoffs_org_idx on public.business_ops_handoffs(organization_id,status,due_at);
create table public.business_ops_handoff_items (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, handoff_id uuid not null,
 kind text not null check(kind in ('history','commitment','checklist','file')),
 label text not null check(length(label) between 1 and 300),
 detail text check(length(detail)<=2000), due_at timestamptz,
 done boolean not null default false, done_by uuid, done_at timestamptz,
 storage_path text check(storage_path ~ '^[0-9a-f-]{36}/[a-z_]+/[0-9a-f-]{36}/[0-9a-f-]{36}$'), file_name text check(length(file_name)<=200),
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(handoff_id,organization_id) references public.business_ops_handoffs(id,organization_id) on delete cascade,
 check((kind='file')=(storage_path is not null))
);
create index business_ops_handoff_items_idx on public.business_ops_handoff_items(handoff_id);

create or replace function public.business_ops_handoff_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); lead boolean; pending int;
begin
 if tg_op='INSERT' then
  if new.status<>'draft' then raise exception 'INVALID_TRANSITION'; end if;
  if actor is not null and (not public.business_ops_is_member_of(new.organization_id,new.from_user) or not public.business_ops_is_member_of(new.organization_id,new.to_user)) then raise exception 'NOT_A_MEMBER'; end if;
  return new;
 end if;
 if actor is null then return new; end if;
 lead:=public.business_ops_is_lead(new.organization_id);
 if old.status in ('closed','cancelled') then raise exception 'LOCKED'; end if;
 if (new.from_user,new.to_user) is distinct from (old.from_user,old.to_user) then
  if old.status not in ('draft','rejected','incomplete') then raise exception 'LOCKED'; end if;
  if not public.business_ops_is_member_of(new.organization_id,new.from_user) or not public.business_ops_is_member_of(new.organization_id,new.to_user) then raise exception 'NOT_A_MEMBER'; end if;
 end if;
 if new.status is not distinct from old.status then
  if old.status in ('accepted') and not lead and actor<>old.to_user then raise exception 'LOCKED'; end if;
  return new;
 end if;
 if (old.status,new.status) not in (('draft','sent'),('rejected','sent'),('incomplete','sent'),('sent','accepted'),('sent','rejected'),('sent','incomplete'),('accepted','closed'),('draft','cancelled'),('sent','cancelled'),('rejected','cancelled'),('incomplete','cancelled')) then raise exception 'INVALID_TRANSITION'; end if;
 if new.status='sent' then
  if not (lead or actor in (old.from_user,old.created_by)) then raise exception 'FORBIDDEN'; end if;
  new.sent_at:=now(); new.response_note:=null;
  perform public.business_ops_notify(new.organization_id,new.to_user,'handoff.received','handoff',new.id,'Transferencia recibida: '||new.title);
 elsif new.status in ('accepted','rejected','incomplete') then
  if actor<>old.to_user then raise exception 'FORBIDDEN'; end if;
  if new.status<>'accepted' and coalesce(length(trim(new.response_note)),0)<3 then raise exception 'REASON_REQUIRED'; end if;
  new.received_at:=now();
  perform public.business_ops_notify(new.organization_id,new.from_user,'handoff.'||new.status,'handoff',new.id,'Transferencia '||new.status||': '||new.title);
 elsif new.status='closed' then
  if not (lead or actor=old.to_user) then raise exception 'FORBIDDEN'; end if;
  select count(*) into pending from public.business_ops_handoff_items where handoff_id=old.id and kind in ('checklist','commitment') and not done;
  if pending>0 then raise exception 'CHECKLIST_PENDING'; end if;
  new.closed_at:=now();
  perform public.business_ops_emit(new.organization_id,'handoff.completed','handoff',new.id,jsonb_build_object('fromDepartment',new.from_department,'toDepartment',new.to_department));
 elsif new.status='cancelled' then
  if not (lead or actor in (old.from_user,old.created_by)) then raise exception 'FORBIDDEN'; end if;
 end if;
 return new;
end $$;

create or replace function public.business_ops_handoff_item_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); h public.business_ops_handoffs;
begin
 if tg_op='DELETE' then select * into h from public.business_ops_handoffs where id=old.handoff_id; else select * into h from public.business_ops_handoffs where id=new.handoff_id; end if;
 if actor is null then return case when tg_op='DELETE' then old else new end; end if;
 if h.status in ('closed','cancelled') then raise exception 'LOCKED'; end if;
 if tg_op='UPDATE' and (new.kind,new.label,new.detail,new.storage_path,new.handoff_id,new.organization_id) is not distinct from (old.kind,old.label,old.detail,old.storage_path,old.handoff_id,old.organization_id) then
  -- Sólo marca de completado: participantes (incluido el receptor) o líderes.
  if new.done is distinct from old.done then new.done_by:=case when new.done then actor end; new.done_at:=case when new.done then now() end; end if;
  return new;
 end if;
 if h.status not in ('draft','rejected','incomplete') then raise exception 'LOCKED'; end if;
 if not (public.business_ops_is_lead(h.organization_id) or actor in (h.from_user,h.created_by)) then raise exception 'FORBIDDEN'; end if;
 return case when tg_op='DELETE' then old else new end;
end $$;

-- ───────────────────────── F1.2 Operations ─────────────────────────
create table public.business_ops_workflow_templates (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 120), description text check(length(description)<=2000),
 steps jsonb not null check(jsonb_typeof(steps)='array' and jsonb_array_length(steps) between 1 and 60),
 active boolean not null default true,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id)
);
create table public.business_ops_workflows (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 template_id uuid, name text not null check(length(name) between 3 and 160), description text check(length(description)<=2000),
 owner_id uuid not null, due_at timestamptz,
 status text not null default 'active' check(status in ('active','completed','cancelled')),
 completed_at timestamptz,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id),
 foreign key(template_id,organization_id) references public.business_ops_workflow_templates(id,organization_id)
);
create table public.business_ops_tasks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 workflow_id uuid, parent_id uuid,
 title text not null check(length(title) between 2 and 200), description text check(length(description)<=4000),
 assignee_id uuid,
 priority text not null default 'normal' check(priority in ('low','normal','high','critical')),
 status text not null default 'todo' check(status in ('todo','in_progress','blocked','awaiting_approval','done','cancelled')),
 due_at timestamptz, requires_approval boolean not null default false,
 approved_by uuid, approved_at timestamptz,
 depends_on uuid[] not null default '{}' check(cardinality(depends_on)<=20),
 blocked_reason text check(length(blocked_reason)<=500),
 escalation_level int not null default 0 check(escalation_level between 0 and 5), escalated_at timestamptz,
 completed_at timestamptz,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id),
 foreign key(workflow_id,organization_id) references public.business_ops_workflows(id,organization_id) on delete cascade,
 foreign key(parent_id,organization_id) references public.business_ops_tasks(id,organization_id) on delete cascade,
 check(parent_id is null or parent_id<>id), check(not (id=any(depends_on)))
);
create index business_ops_tasks_org_idx on public.business_ops_tasks(organization_id,status,due_at);
create index business_ops_tasks_assignee_idx on public.business_ops_tasks(organization_id,assignee_id) where status not in ('done','cancelled');
create index business_ops_tasks_workflow_idx on public.business_ops_tasks(workflow_id);

create or replace function public.business_ops_task_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); lead boolean; v_owner uuid;
begin
 if tg_op='INSERT' then
  if new.status<>'todo' then raise exception 'INVALID_TRANSITION'; end if;
 end if;
 if new.assignee_id is not null and (tg_op='INSERT' or new.assignee_id is distinct from old.assignee_id) and actor is not null and not public.business_ops_is_member_of(new.organization_id,new.assignee_id) then raise exception 'NOT_A_MEMBER'; end if;
 if cardinality(new.depends_on)>0 and (tg_op='INSERT' or new.depends_on is distinct from old.depends_on) then
  if (select count(*) from public.business_ops_tasks t where t.id=any(new.depends_on) and t.organization_id=new.organization_id)<>cardinality(new.depends_on) then raise exception 'INVALID_DEPENDENCY'; end if;
  if tg_op='UPDATE' and exists(with recursive chain(id) as (select unnest(new.depends_on) union select unnest(t.depends_on) from public.business_ops_tasks t join chain c on t.id=c.id) select 1 from chain where id=new.id) then raise exception 'DEPENDENCY_CYCLE'; end if;
 end if;
 if tg_op='INSERT' then
  if new.assignee_id is not null then perform public.business_ops_notify(new.organization_id,new.assignee_id,'task.assigned','task',new.id,'Tarea asignada: '||new.title); end if;
  return new;
 end if;
 if actor is null then return new; end if;
 lead:=public.business_ops_is_lead(new.organization_id);
 if not lead and actor is distinct from old.created_by and (new.assignee_id,new.due_at,new.priority,new.requires_approval,new.depends_on,new.workflow_id,new.parent_id,new.title) is distinct from (old.assignee_id,old.due_at,old.priority,old.requires_approval,old.depends_on,old.workflow_id,old.parent_id,old.title) then raise exception 'FORBIDDEN'; end if;
 if (new.approved_by,new.approved_at,new.escalation_level,new.escalated_at) is distinct from (old.approved_by,old.approved_at,old.escalation_level,old.escalated_at) and not lead then raise exception 'FORBIDDEN'; end if;
 if new.assignee_id is distinct from old.assignee_id then
  perform public.business_ops_notify(new.organization_id,new.assignee_id,'task.assigned','task',new.id,'Tarea asignada: '||new.title);
 end if;
 if new.status is not distinct from old.status then return new; end if;
 if (old.status,new.status) not in (('todo','in_progress'),('todo','blocked'),('todo','done'),('todo','awaiting_approval'),('in_progress','blocked'),('blocked','in_progress'),('in_progress','awaiting_approval'),('in_progress','done'),('awaiting_approval','done'),('awaiting_approval','in_progress'),('done','in_progress'),('todo','cancelled'),('in_progress','cancelled'),('blocked','cancelled'),('awaiting_approval','cancelled')) then raise exception 'INVALID_TRANSITION'; end if;
 if new.status in ('in_progress','awaiting_approval','done') and old.status<>'done' and exists(select 1 from public.business_ops_tasks d where d.id=any(new.depends_on) and d.status not in ('done','cancelled')) then raise exception 'DEPENDENCY_PENDING'; end if;
 if new.status='blocked' and coalesce(length(trim(new.blocked_reason)),0)<3 then raise exception 'REASON_REQUIRED'; end if;
 if new.status in ('cancelled') or old.status='done' then if not (lead or actor=old.created_by) then raise exception 'FORBIDDEN'; end if; end if;
 if new.status='awaiting_approval' then
  if not new.requires_approval then raise exception 'APPROVAL_NOT_REQUIRED'; end if;
  select w.owner_id into v_owner from public.business_ops_workflows w where w.id=new.workflow_id;
  perform public.business_ops_notify(new.organization_id,coalesce(v_owner,new.created_by),'task.approval_requested','task',new.id,'Aprobación solicitada: '||new.title);
 end if;
 if new.status='done' then
  if exists(select 1 from public.business_ops_tasks s where s.parent_id=new.id and s.status not in ('done','cancelled')) then raise exception 'SUBTASKS_PENDING'; end if;
  if new.requires_approval then
   if old.status<>'awaiting_approval' then raise exception 'APPROVAL_REQUIRED'; end if;
   if not lead or actor is not distinct from old.assignee_id then raise exception 'APPROVER_FORBIDDEN'; end if;
   new.approved_by:=actor; new.approved_at:=now();
  end if;
  new.completed_at:=now();
 else
  new.completed_at:=null;
  if old.status='awaiting_approval' and new.status='in_progress' then perform public.business_ops_notify(new.organization_id,new.assignee_id,'task.approval_rejected','task',new.id,'Aprobación rechazada: '||new.title); end if;
 end if;
 if new.status<>'blocked' then new.blocked_reason:=case when new.status='done' then null else new.blocked_reason end; end if;
 return new;
end $$;

create or replace function public.business_ops_task_after() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='done' and old.status<>'done' then
  perform public.business_ops_emit(new.organization_id,'operations.task.completed','task',new.id,jsonb_build_object('workflowId',new.workflow_id,'priority',new.priority,'onTime',new.due_at is null or new.completed_at<=new.due_at));
 end if;
 if new.workflow_id is not null and new.status is distinct from old.status then
  update public.business_ops_workflows w set status=case when exists(select 1 from public.business_ops_tasks t where t.workflow_id=w.id and t.status not in ('done','cancelled')) then 'active' else 'completed' end,
   completed_at=case when exists(select 1 from public.business_ops_tasks t where t.workflow_id=w.id and t.status not in ('done','cancelled')) then null else now() end
  where w.id=new.workflow_id and w.status<>'cancelled';
 end if;
 return null;
end $$;

-- Instancia una plantilla como proceso real (invoker: respeta RLS del usuario).
create or replace function public.business_ops_start_workflow(p_org uuid,p_template uuid,p_name text,p_owner uuid,p_start date default current_date) returns uuid
language plpgsql security invoker set search_path='' as $$
declare wf uuid; tpl public.business_ops_workflow_templates; step jsonb; ids uuid[]:='{}'; deps uuid[]; i int:=0; nid uuid;
begin
 if not public.business_ops_is_lead(p_org) then raise exception 'FORBIDDEN'; end if;
 select * into tpl from public.business_ops_workflow_templates where id=p_template and organization_id=p_org and active;
 if tpl.id is null then raise exception 'NOT_FOUND'; end if;
 insert into public.business_ops_workflows(organization_id,template_id,name,owner_id,description) values(p_org,tpl.id,p_name,p_owner,tpl.description) returning id into wf;
 for step in select * from jsonb_array_elements(tpl.steps) loop
  select coalesce(array_agg(ids[v::int+1]),'{}') into deps from jsonb_array_elements_text(coalesce(step->'depends_on','[]'::jsonb)) d(v) where v::int<i;
  insert into public.business_ops_tasks(organization_id,workflow_id,title,description,priority,requires_approval,due_at,depends_on,assignee_id)
  values(p_org,wf,step->>'title',step->>'description',coalesce(step->>'priority','normal'),coalesce((step->>'requires_approval')::boolean,false),
   (p_start+coalesce((step->>'offset_days')::int,0))::timestamptz+interval '18 hours',deps,nullif(step->>'assignee_id','')::uuid) returning id into nid;
  ids:=ids||nid; i:=i+1;
 end loop;
 return wf;
end $$;

-- Escalación de vencidas + alertas de plazos (líderes). Idempotente por día.
create or replace function public.business_ops_scan_alerts(p_org uuid) returns int
language plpgsql security definer set search_path='' as $$
declare n int:=0; r record; lead_id uuid:=(select auth.uid());
begin
 if not public.business_ops_is_lead(p_org) then raise exception 'FORBIDDEN'; end if;
 for r in select id,title,assignee_id,created_by from public.business_ops_tasks where organization_id=p_org and status not in ('done','cancelled') and due_at<now() and (escalated_at is null or escalated_at<now()-interval '1 day') loop
  update public.business_ops_tasks set escalation_level=least(escalation_level+1,5),escalated_at=now() where id=r.id;
  perform public.business_ops_notify(p_org,r.assignee_id,'task.overdue','task',r.id,'Tarea vencida: '||r.title);
  perform public.business_ops_notify(p_org,r.created_by,'task.escalated','task',r.id,'Escalación: '||r.title);
  n:=n+1;
 end loop;
 for r in select id,title,to_user,from_user from public.business_ops_handoffs where organization_id=p_org and status in ('sent','incomplete','accepted') and due_at<now() loop
  perform public.business_ops_notify(p_org,r.to_user,'handoff.overdue','handoff',r.id,'Transferencia vencida: '||r.title);
  perform public.business_ops_notify(p_org,r.from_user,'handoff.overdue','handoff',r.id,'Transferencia vencida: '||r.title); n:=n+1;
 end loop;
 for r in select t.id,t.title,t.owner_id from public.business_ops_onboarding_tasks t where t.organization_id=p_org and t.done_at is null and t.due_at<now() loop
  perform public.business_ops_notify(p_org,r.owner_id,'onboarding.task_overdue','onboarding_task',r.id,'Incorporación vencida: '||r.title); n:=n+1;
 end loop;
 for r in select id,title from public.business_ops_articles where organization_id=p_org and status='published' and review_due_at<now() loop
  perform public.business_ops_notify(p_org,(select owner_id from public.business_ops_articles where id=r.id),'knowledge.review_due','article',r.id,'Revisión pendiente: '||r.title); n:=n+1;
 end loop;
 return n;
end $$;

create table public.business_ops_comments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 resource_type text not null check(resource_type in ('handoff','task','article','onboarding')),
 resource_id uuid not null,
 body text not null check(length(body) between 1 and 4000),
 storage_path text check(storage_path ~ '^[0-9a-f-]{36}/[a-z_]+/[0-9a-f-]{36}/[0-9a-f-]{36}$'), file_name text check(length(file_name)<=200),
 author_id uuid not null default auth.uid(), created_at timestamptz not null default now()
);
create index business_ops_comments_idx on public.business_ops_comments(resource_type,resource_id,created_at);

-- ───────────────────────── F1.3 Knowledge ─────────────────────────
create table public.business_ops_articles (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 kind text not null default 'article' check(kind in ('procedure','article','guide')),
 department text check(length(department)<=80), position_key text check(position_key ~ '^[a-z0-9_-]{2,64}$'),
 title text not null check(length(title) between 3 and 200),
 body text not null default '' check(length(body)<=60000),
 status text not null default 'draft' check(status in ('draft','in_review','published','archived')),
 visibility text not null default 'organization' check(visibility in ('organization','leads')),
 owner_id uuid not null default auth.uid(),
 review_due_at date, current_version int not null default 1,
 related_article_ids uuid[] not null default '{}' check(cardinality(related_article_ids)<=20),
 workflow_template_ids uuid[] not null default '{}' check(cardinality(workflow_template_ids)<=20),
 approved_by uuid, published_at timestamptz,
 search tsvector generated always as (to_tsvector('simple'::regconfig,coalesce(title,'')||' '||coalesce(department,'')||' '||coalesce(body,''))) stored,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id)
);
create index business_ops_articles_search on public.business_ops_articles using gin(search);
create index business_ops_articles_org on public.business_ops_articles(organization_id,status,review_due_at);
create table public.business_ops_article_versions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, article_id uuid not null, version int not null,
 title text not null, body text not null, edited_by uuid, created_at timestamptz not null default now(),
 unique(article_id,version),
 foreign key(article_id,organization_id) references public.business_ops_articles(id,organization_id) on delete cascade
);

create or replace function public.business_ops_article_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); lead boolean;
begin
 if cardinality(new.related_article_ids)>0 and (select count(*) from public.business_ops_articles a where a.id=any(new.related_article_ids) and a.organization_id=new.organization_id)<>cardinality(new.related_article_ids) then raise exception 'INVALID_RELATION'; end if;
 if cardinality(new.workflow_template_ids)>0 and (select count(*) from public.business_ops_workflow_templates a where a.id=any(new.workflow_template_ids) and a.organization_id=new.organization_id)<>cardinality(new.workflow_template_ids) then raise exception 'INVALID_RELATION'; end if;
 if tg_op='INSERT' then
  if new.status<>'draft' then raise exception 'INVALID_TRANSITION'; end if;
  if actor is not null then new.owner_id:=actor; end if;
  new.current_version:=1; return new;
 end if;
 if actor is null then return new; end if;
 lead:=public.business_ops_is_lead(new.organization_id);
 if new.owner_id is distinct from old.owner_id and not lead then raise exception 'FORBIDDEN'; end if;
 if old.status in ('published','archived') and not lead and (new.title,new.body,new.visibility) is distinct from (old.title,old.body,old.visibility) then raise exception 'FORBIDDEN'; end if;
 if (new.title,new.body) is distinct from (old.title,old.body) then new.current_version:=old.current_version+1; else new.current_version:=old.current_version; end if;
 if new.status is distinct from old.status then
  if (old.status,new.status) not in (('draft','in_review'),('in_review','draft'),('in_review','published'),('published','archived'),('published','in_review'),('archived','draft')) then raise exception 'INVALID_TRANSITION'; end if;
  if new.status='in_review' and not (lead or actor=old.owner_id) then raise exception 'FORBIDDEN'; end if;
  if new.status in ('published','archived') or old.status='archived' then
   if not lead then raise exception 'FORBIDDEN'; end if;
   if new.status='published' and actor=old.owner_id and not public.business_ops_is_admin(new.organization_id) then raise exception 'EDITORIAL_REVIEW_REQUIRED'; end if;
  end if;
  if new.status='published' then
   new.approved_by:=actor; new.published_at:=now();
   if new.review_due_at is null then new.review_due_at:=(current_date+180); end if;
  end if;
 end if;
 return new;
end $$;
create or replace function public.business_ops_article_after() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or (new.title,new.body) is distinct from (old.title,old.body) then
  insert into public.business_ops_article_versions(organization_id,article_id,version,title,body,edited_by) values(new.organization_id,new.id,new.current_version,new.title,new.body,(select auth.uid()));
 end if;
 if tg_op='UPDATE' and new.status='published' and old.status<>'published' then
  perform public.business_ops_emit(new.organization_id,'knowledge.article.published','article',new.id,jsonb_build_object('version',new.current_version,'kind',new.kind,'department',new.department));
 end if;
 return null;
end $$;

-- ───────────────────────── F1.5 Onboarding ─────────────────────────
create table public.business_ops_onboarding_templates (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 position_key text check(position_key ~ '^[a-z0-9_-]{2,64}$'),
 name text not null check(length(name) between 3 and 120),
 tasks jsonb not null check(jsonb_typeof(tasks)='array' and jsonb_array_length(tasks) between 1 and 80),
 active boolean not null default true,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id)
);
create table public.business_ops_onboardings (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 employee_id uuid not null, template_id uuid, position_key text check(position_key ~ '^[a-z0-9_-]{2,64}$'),
 start_date date not null, hr_owner_id uuid, it_owner_id uuid, manager_id uuid,
 status text not null default 'active' check(status in ('active','completed','cancelled')),
 integration_confirmed_by uuid, integration_confirmed_at timestamptz, confirmation_note text check(length(confirmation_note)<=1000),
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id),
 foreign key(template_id,organization_id) references public.business_ops_onboarding_templates(id,organization_id)
);
create unique index business_ops_onboardings_active on public.business_ops_onboardings(organization_id,employee_id) where status='active';
create table public.business_ops_onboarding_tasks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, onboarding_id uuid not null,
 title text not null check(length(title) between 2 and 200),
 phase text not null check(phase in ('day1','d30','d60','d90')),
 area text not null check(area in ('hr','it','manager','employee')),
 kind text not null default 'task' check(kind in ('task','tool','document')),
 owner_id uuid, due_at timestamptz, requires_evidence boolean not null default false,
 evidence_path text check(evidence_path ~ '^[0-9a-f-]{36}/[a-z_]+/[0-9a-f-]{36}/[0-9a-f-]{36}$'), evidence_name text check(length(evidence_name)<=200),
 done_at timestamptz, done_by uuid,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(onboarding_id,organization_id) references public.business_ops_onboardings(id,organization_id) on delete cascade
);
create index business_ops_onboarding_tasks_idx on public.business_ops_onboarding_tasks(onboarding_id);

create or replace function public.business_ops_onboarding_task_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); o public.business_ops_onboardings;
begin
 select * into o from public.business_ops_onboardings where id=new.onboarding_id;
 if actor is null then return new; end if;
 if o.status<>'active' then raise exception 'LOCKED'; end if;
 if tg_op='INSERT' then
  if not public.business_ops_is_lead(new.organization_id) then raise exception 'FORBIDDEN'; end if;
  perform public.business_ops_notify(new.organization_id,new.owner_id,'onboarding.task_assigned','onboarding',new.onboarding_id,'Incorporación: '||new.title);
  return new;
 end if;
 if (new.title,new.phase,new.area,new.kind,new.owner_id,new.due_at,new.requires_evidence) is distinct from (old.title,old.phase,old.area,old.kind,old.owner_id,old.due_at,old.requires_evidence) and not public.business_ops_is_lead(new.organization_id) then raise exception 'FORBIDDEN'; end if;
 if (new.done_at is null)<>(old.done_at is null) then
  if not (public.business_ops_is_lead(new.organization_id) or actor=old.owner_id or (old.area='employee' and actor=o.employee_id)) then raise exception 'FORBIDDEN'; end if;
  if new.done_at is not null then
   if new.requires_evidence and new.evidence_path is null then raise exception 'EVIDENCE_REQUIRED'; end if;
   new.done_at:=now(); new.done_by:=actor;
  else new.done_by:=null; end if;
 end if;
 return new;
end $$;
create or replace function public.business_ops_onboarding_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid());
begin
 if tg_op='INSERT' then
  if new.status<>'active' then raise exception 'INVALID_TRANSITION'; end if;
  if actor is not null and not public.business_ops_is_member_of(new.organization_id,new.employee_id) then raise exception 'NOT_A_MEMBER'; end if;
  return new;
 end if;
 if actor is null then return new; end if;
 if old.status<>'active' then raise exception 'LOCKED'; end if;
 if not public.business_ops_is_lead(new.organization_id) then raise exception 'FORBIDDEN'; end if;
 if new.status='completed' then
  if actor=old.employee_id then raise exception 'FORBIDDEN'; end if;
  if exists(select 1 from public.business_ops_onboarding_tasks t where t.onboarding_id=old.id and t.done_at is null) then raise exception 'TASKS_PENDING'; end if;
  new.integration_confirmed_by:=actor; new.integration_confirmed_at:=now();
  perform public.business_ops_emit(new.organization_id,'onboarding.completed','onboarding',new.id,jsonb_build_object('positionKey',new.position_key,'startDate',new.start_date));
 end if;
 return new;
end $$;

create or replace function public.business_ops_start_onboarding(p_org uuid,p_employee uuid,p_template uuid,p_start date,p_hr uuid,p_it uuid,p_manager uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare tpl public.business_ops_onboarding_templates; ob uuid; t jsonb; area text;
begin
 if not public.business_ops_is_lead(p_org) then raise exception 'FORBIDDEN'; end if;
 select * into tpl from public.business_ops_onboarding_templates where id=p_template and organization_id=p_org and active;
 if tpl.id is null then raise exception 'NOT_FOUND'; end if;
 if (p_hr is not null and not public.business_ops_is_member_of(p_org,p_hr)) or (p_it is not null and not public.business_ops_is_member_of(p_org,p_it)) or (p_manager is not null and not public.business_ops_is_member_of(p_org,p_manager)) then raise exception 'NOT_A_MEMBER'; end if;
 insert into public.business_ops_onboardings(organization_id,employee_id,template_id,position_key,start_date,hr_owner_id,it_owner_id,manager_id)
 values(p_org,p_employee,tpl.id,tpl.position_key,p_start,p_hr,p_it,p_manager) returning id into ob;
 for t in select * from jsonb_array_elements(tpl.tasks) loop
  area:=coalesce(t->>'area','manager');
  insert into public.business_ops_onboarding_tasks(organization_id,onboarding_id,title,phase,area,kind,owner_id,due_at,requires_evidence)
  values(p_org,ob,t->>'title',coalesce(t->>'phase','d30'),area,coalesce(t->>'kind','task'),
   case area when 'hr' then p_hr when 'it' then p_it when 'employee' then p_employee else p_manager end,
   (p_start+coalesce((t->>'offset_days')::int,case coalesce(t->>'phase','d30') when 'day1' then 0 when 'd30' then 30 when 'd60' then 60 else 90 end))::timestamptz+interval '18 hours',
   coalesce((t->>'requires_evidence')::boolean,false));
 end loop;
 return ob;
end $$;

-- ───────────────────────── F1.6 Coverage ─────────────────────────
create table public.business_ops_critical_roles (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 2 and 120), position_key text check(position_key ~ '^[a-z0-9_-]{2,64}$'),
 department text check(length(department)<=80),
 criticality text not null default 'medium' check(criticality in ('low','medium','high')),
 holder_id uuid, backup_ids uuid[] not null default '{}' check(cardinality(backup_ids)<=10),
 competencies text[] not null default '{}' check(cardinality(competencies)<=30),
 processes text[] not null default '{}' check(cardinality(processes)<=30),
 substitution_plan text check(length(substitution_plan)<=4000),
 knowledge_article_ids uuid[] not null default '{}' check(cardinality(knowledge_article_ids)<=20),
 last_reviewed_at timestamptz,
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,organization_id), check(holder_id is null or not (holder_id=any(backup_ids)))
);
-- Ausencias: sólo fechas y tipo operativo genérico. Sin motivo médico ni datos sensibles.
create table public.business_ops_absences (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null, starts_on date not null, ends_on date not null check(ends_on>=starts_on and ends_on-starts_on<=366),
 kind text not null default 'planned' check(kind in ('planned','unplanned','training','other')),
 note text check(length(note)<=200),
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index business_ops_absences_idx on public.business_ops_absences(organization_id,starts_on,ends_on);

create or replace function public.business_ops_role_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
 if (select auth.uid()) is not null then
  if new.holder_id is not null and not public.business_ops_is_member_of(new.organization_id,new.holder_id) then raise exception 'NOT_A_MEMBER'; end if;
  foreach u in array new.backup_ids loop if not public.business_ops_is_member_of(new.organization_id,u) then raise exception 'NOT_A_MEMBER'; end if; end loop;
 end if;
 if cardinality(new.knowledge_article_ids)>0 and (select count(*) from public.business_ops_articles a where a.id=any(new.knowledge_article_ids) and a.organization_id=new.organization_id)<>cardinality(new.knowledge_article_ids) then raise exception 'INVALID_RELATION'; end if;
 return new;
end $$;
create or replace function public.business_ops_role_after() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.criticality<>'low' and cardinality(new.backup_ids)=0 and (tg_op='INSERT' or cardinality(old.backup_ids)>0 or old.criticality='low') then
  perform public.business_ops_emit(new.organization_id,'coverage.risk.detected','critical_role',new.id,jsonb_build_object('reason','no_backup','criticality',new.criticality));
 end if;
 return null;
end $$;
-- Registro explícito de riesgos detectados en la evaluación (sólo líderes, razones acotadas).
create or replace function public.business_ops_record_coverage_risk(p_org uuid,p_role uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.business_ops_is_lead(p_org) then raise exception 'FORBIDDEN'; end if;
 if p_reason not in ('no_backup','all_absent','no_plan','no_knowledge') then raise exception 'INVALID_REASON'; end if;
 if not exists(select 1 from public.business_ops_critical_roles where id=p_role and organization_id=p_org) then raise exception 'NOT_FOUND'; end if;
 if exists(select 1 from public.business_ops_events where resource_id=p_role and event_type='coverage.risk.detected' and payload->>'reason'=p_reason and occurred_at>now()-interval '1 day') then return; end if;
 perform public.business_ops_emit(p_org,'coverage.risk.detected','critical_role',p_role,jsonb_build_object('reason',p_reason));
end $$;

-- ───────────────────────── F1.4 Team Pulse ─────────────────────────
-- Cortes históricos agregados a nivel equipo (sin datos individuales sensibles).
create table public.business_ops_pulse_snapshots (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 taken_at timestamptz not null default now(), taken_by uuid default auth.uid(),
 metrics jsonb not null check(jsonb_typeof(metrics)='object' and length(metrics::text)<=4000)
);
create index business_ops_pulse_idx on public.business_ops_pulse_snapshots(organization_id,taken_at desc);

-- Visibilidad genérica para comentarios (invoker: aplica RLS de cada tabla padre).
create or replace function public.business_ops_can_see(p_type text,p_id uuid) returns boolean
language plpgsql stable security invoker set search_path='' as $$
begin
 return case p_type
  when 'handoff' then exists(select 1 from public.business_ops_handoffs where id=p_id)
  when 'task' then exists(select 1 from public.business_ops_tasks where id=p_id)
  when 'article' then exists(select 1 from public.business_ops_articles where id=p_id)
  when 'onboarding' then exists(select 1 from public.business_ops_onboardings where id=p_id)
  else false end;
end $$;

-- ───────────────────────── Triggers ─────────────────────────
create trigger business_ops_touch before insert or update on public.business_ops_handoffs for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_handoff_items for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_workflow_templates for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_workflows for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_tasks for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_articles for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_onboarding_templates for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_onboardings for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_onboarding_tasks for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_critical_roles for each row execute function public.business_ops_touch();
create trigger business_ops_touch before insert or update on public.business_ops_absences for each row execute function public.business_ops_touch();

create trigger business_ops_guard before insert or update on public.business_ops_handoffs for each row execute function public.business_ops_handoff_guard();
create trigger business_ops_guard before insert or update or delete on public.business_ops_handoff_items for each row execute function public.business_ops_handoff_item_guard();
create trigger business_ops_guard before insert or update on public.business_ops_tasks for each row execute function public.business_ops_task_guard();
create trigger business_ops_after after update on public.business_ops_tasks for each row execute function public.business_ops_task_after();
create trigger business_ops_guard before insert or update on public.business_ops_articles for each row execute function public.business_ops_article_guard();
create trigger business_ops_after after insert or update on public.business_ops_articles for each row execute function public.business_ops_article_after();
create trigger business_ops_guard before insert or update on public.business_ops_onboardings for each row execute function public.business_ops_onboarding_guard();
create trigger business_ops_guard before insert or update on public.business_ops_onboarding_tasks for each row execute function public.business_ops_onboarding_task_guard();
create trigger business_ops_guard before insert or update on public.business_ops_critical_roles for each row execute function public.business_ops_role_guard();
create trigger business_ops_after after insert or update on public.business_ops_critical_roles for each row execute function public.business_ops_role_after();

create trigger business_ops_audit after insert or update or delete on public.business_ops_handoffs for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update or delete on public.business_ops_handoff_items for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update or delete on public.business_ops_workflows for each row execute function public.business_ops_audit_trg('status_only');
create trigger business_ops_audit after insert or update or delete on public.business_ops_tasks for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update on public.business_ops_articles for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update on public.business_ops_onboardings for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update on public.business_ops_onboarding_tasks for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update or delete on public.business_ops_critical_roles for each row execute function public.business_ops_audit_trg('all');
create trigger business_ops_audit after insert or update or delete on public.business_ops_absences for each row execute function public.business_ops_audit_trg('all');

-- ───────────────────────── RLS ─────────────────────────
alter table public.business_ops_audit enable row level security;
alter table public.business_ops_events enable row level security;
alter table public.business_ops_notifications enable row level security;
alter table public.business_ops_settings enable row level security;
alter table public.business_ops_handoffs enable row level security;
alter table public.business_ops_handoff_items enable row level security;
alter table public.business_ops_workflow_templates enable row level security;
alter table public.business_ops_workflows enable row level security;
alter table public.business_ops_tasks enable row level security;
alter table public.business_ops_comments enable row level security;
alter table public.business_ops_articles enable row level security;
alter table public.business_ops_article_versions enable row level security;
alter table public.business_ops_onboarding_templates enable row level security;
alter table public.business_ops_onboardings enable row level security;
alter table public.business_ops_onboarding_tasks enable row level security;
alter table public.business_ops_critical_roles enable row level security;
alter table public.business_ops_absences enable row level security;
alter table public.business_ops_pulse_snapshots enable row level security;

create policy audit_read on public.business_ops_audit for select to authenticated using(public.business_ops_is_lead(organization_id));
create policy events_read on public.business_ops_events for select to authenticated using(public.business_ops_is_admin(organization_id));
create policy notif_read on public.business_ops_notifications for select to authenticated using(recipient_id=(select auth.uid()) and public.business_ops_role(organization_id) is not null);
create policy notif_mark on public.business_ops_notifications for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
create policy settings_read on public.business_ops_settings for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy settings_write on public.business_ops_settings for all to authenticated using(public.business_ops_is_admin(organization_id)) with check(public.business_ops_is_admin(organization_id));

create policy handoff_read on public.business_ops_handoffs for select to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or (select auth.uid()) in (from_user,to_user,created_by)));
create policy handoff_insert on public.business_ops_handoffs for insert to authenticated with check(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or from_user=(select auth.uid())));
create policy handoff_update on public.business_ops_handoffs for update to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or (select auth.uid()) in (from_user,to_user,created_by))) with check(public.business_ops_role(organization_id) is not null);
create policy handoff_item_read on public.business_ops_handoff_items for select to authenticated using(exists(select 1 from public.business_ops_handoffs h where h.id=handoff_id and h.organization_id=business_ops_handoff_items.organization_id));
create policy handoff_item_write on public.business_ops_handoff_items for all to authenticated using(exists(select 1 from public.business_ops_handoffs h where h.id=handoff_id and h.organization_id=business_ops_handoff_items.organization_id)) with check(exists(select 1 from public.business_ops_handoffs h where h.id=handoff_id and h.organization_id=business_ops_handoff_items.organization_id));

create policy tpl_read on public.business_ops_workflow_templates for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy tpl_write on public.business_ops_workflow_templates for all to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));
create policy wf_read on public.business_ops_workflows for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy wf_write on public.business_ops_workflows for all to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));
create policy task_read on public.business_ops_tasks for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy task_insert on public.business_ops_tasks for insert to authenticated with check(public.business_ops_is_lead(organization_id) or (public.business_ops_role(organization_id) is not null and assignee_id=(select auth.uid()) and workflow_id is null));
create policy task_update on public.business_ops_tasks for update to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or (select auth.uid()) in (assignee_id,created_by))) with check(public.business_ops_role(organization_id) is not null);
create policy task_delete on public.business_ops_tasks for delete to authenticated using(public.business_ops_is_lead(organization_id) and status='todo');

create policy comment_read on public.business_ops_comments for select to authenticated using(public.business_ops_role(organization_id) is not null and public.business_ops_can_see(resource_type,resource_id));
create policy comment_insert on public.business_ops_comments for insert to authenticated with check(author_id=(select auth.uid()) and public.business_ops_role(organization_id) is not null and public.business_ops_can_see(resource_type,resource_id));

create policy article_read on public.business_ops_articles for select to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or owner_id=(select auth.uid()) or (status='published' and visibility='organization')));
create policy article_insert on public.business_ops_articles for insert to authenticated with check(public.business_ops_role(organization_id) is not null);
create policy article_update on public.business_ops_articles for update to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or owner_id=(select auth.uid()))) with check(public.business_ops_role(organization_id) is not null);
create policy article_version_read on public.business_ops_article_versions for select to authenticated using(exists(select 1 from public.business_ops_articles a where a.id=article_id and (public.business_ops_is_lead(a.organization_id) or a.owner_id=(select auth.uid()))));

create policy ob_tpl_read on public.business_ops_onboarding_templates for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy ob_tpl_write on public.business_ops_onboarding_templates for all to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));
create policy ob_read on public.business_ops_onboardings for select to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or (select auth.uid()) in (employee_id,hr_owner_id,it_owner_id,manager_id)));
create policy ob_insert on public.business_ops_onboardings for insert to authenticated with check(public.business_ops_is_lead(organization_id));
create policy ob_update on public.business_ops_onboardings for update to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));
create policy ob_task_read on public.business_ops_onboarding_tasks for select to authenticated using(exists(select 1 from public.business_ops_onboardings o where o.id=onboarding_id and o.organization_id=business_ops_onboarding_tasks.organization_id));
create policy ob_task_insert on public.business_ops_onboarding_tasks for insert to authenticated with check(public.business_ops_is_lead(organization_id) and exists(select 1 from public.business_ops_onboardings o where o.id=onboarding_id and o.organization_id=business_ops_onboarding_tasks.organization_id));
create policy ob_task_update on public.business_ops_onboarding_tasks for update to authenticated using(exists(select 1 from public.business_ops_onboardings o where o.id=onboarding_id and o.organization_id=business_ops_onboarding_tasks.organization_id)) with check(public.business_ops_role(organization_id) is not null);

create policy role_read on public.business_ops_critical_roles for select to authenticated using(public.business_ops_role(organization_id) is not null);
create policy role_write on public.business_ops_critical_roles for all to authenticated using(public.business_ops_is_lead(organization_id)) with check(public.business_ops_is_lead(organization_id));
create policy absence_read on public.business_ops_absences for select to authenticated using(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or user_id=(select auth.uid())));
create policy absence_insert on public.business_ops_absences for insert to authenticated with check(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or user_id=(select auth.uid())) and public.business_ops_is_member_of(organization_id,user_id));
create policy absence_change on public.business_ops_absences for update to authenticated using(public.business_ops_is_lead(organization_id) or created_by=(select auth.uid())) with check(public.business_ops_role(organization_id) is not null and (public.business_ops_is_lead(organization_id) or user_id=(select auth.uid())));
create policy absence_delete on public.business_ops_absences for delete to authenticated using(public.business_ops_is_lead(organization_id) or created_by=(select auth.uid()));
create policy pulse_read on public.business_ops_pulse_snapshots for select to authenticated using(public.business_ops_is_lead(organization_id));
create policy pulse_insert on public.business_ops_pulse_snapshots for insert to authenticated with check(public.business_ops_is_lead(organization_id) and taken_by=(select auth.uid()));

-- ───────────────────────── Privilegios ─────────────────────────
revoke all on public.business_ops_audit,public.business_ops_events,public.business_ops_notifications,public.business_ops_settings,public.business_ops_handoffs,public.business_ops_handoff_items,public.business_ops_workflow_templates,public.business_ops_workflows,public.business_ops_tasks,public.business_ops_comments,public.business_ops_articles,public.business_ops_article_versions,public.business_ops_onboarding_templates,public.business_ops_onboardings,public.business_ops_onboarding_tasks,public.business_ops_critical_roles,public.business_ops_absences,public.business_ops_pulse_snapshots from public,anon,authenticated;
grant select on public.business_ops_audit,public.business_ops_events,public.business_ops_article_versions to authenticated;
grant select on public.business_ops_notifications to authenticated;
grant update(read_at) on public.business_ops_notifications to authenticated;
grant select,insert on public.business_ops_comments,public.business_ops_pulse_snapshots to authenticated;
grant select,insert,update on public.business_ops_settings,public.business_ops_handoffs,public.business_ops_workflows,public.business_ops_articles,public.business_ops_onboardings,public.business_ops_onboarding_tasks to authenticated;
grant select,insert,update,delete on public.business_ops_handoff_items,public.business_ops_workflow_templates,public.business_ops_tasks,public.business_ops_onboarding_templates,public.business_ops_critical_roles,public.business_ops_absences to authenticated;
grant all on public.business_ops_audit,public.business_ops_events,public.business_ops_notifications,public.business_ops_settings,public.business_ops_handoffs,public.business_ops_handoff_items,public.business_ops_workflow_templates,public.business_ops_workflows,public.business_ops_tasks,public.business_ops_comments,public.business_ops_articles,public.business_ops_article_versions,public.business_ops_onboarding_templates,public.business_ops_onboardings,public.business_ops_onboarding_tasks,public.business_ops_critical_roles,public.business_ops_absences,public.business_ops_pulse_snapshots to service_role;
revoke all on function public.business_ops_start_workflow(uuid,uuid,text,uuid,date),public.business_ops_start_onboarding(uuid,uuid,uuid,date,uuid,uuid,uuid),public.business_ops_scan_alerts(uuid),public.business_ops_record_coverage_risk(uuid,uuid,text) from public,anon;
grant execute on function public.business_ops_start_workflow(uuid,uuid,text,uuid,date),public.business_ops_start_onboarding(uuid,uuid,uuid,date,uuid,uuid,uuid),public.business_ops_scan_alerts(uuid),public.business_ops_record_coverage_risk(uuid,uuid,text),public.business_ops_role(uuid),public.business_ops_is_lead(uuid),public.business_ops_is_admin(uuid),public.business_ops_is_member_of(uuid,uuid),public.business_ops_can_see(text,uuid),public.business_ops_directory(uuid) to authenticated;
