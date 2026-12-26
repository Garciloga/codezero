-- Business Operations · enlaza las tareas de incorporación con los hitos 30/60/90 de Personas.
-- Aditiva: una columna opcional. No migra, modifica ni borra registros existentes de ninguno de los dos flujos.
-- Cada flujo conserva su regla: la tarea la completa quien ya podía completarla; el hito sólo se confirma
-- si quien actúa cumple onboarding_can_confirm (líder con acceso a la persona, nunca la propia persona).
-- Reversa: supabase/rollbacks/20261226091000_business_ops_onboarding_milestones.down.sql

alter table public.business_ops_onboarding_tasks add column milestone_key text
 constraint business_ops_onboarding_tasks_milestone_format check(milestone_key ~ '^d(30|60|90)-[a-z0-9]+(-[a-z0-9]+)*$' and length(milestone_key)<=60),
 add constraint business_ops_onboarding_tasks_milestone_phase check(milestone_key is null or split_part(milestone_key,'-',1)=phase);
-- Un hito se captura en una sola tarea por incorporación.
create unique index business_ops_onboarding_tasks_milestone on public.business_ops_onboarding_tasks(onboarding_id,milestone_key) where milestone_key is not null;

-- Antes de guardar: sólo líderes enlazan; no se puede desmarcar una tarea cuyo hito confirmado no puedes retirar.
create or replace function public.business_ops_milestone_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); v_employee uuid;
begin
 -- Reflejo automático de un hito ya confirmado: queda a nombre de quien lo confirmó, no de quien enlazó la tarea.
 if pg_trigger_depth()>1 and old.done_at is null and new.done_at is not null and new.milestone_key is not null then
  new.done_by:=coalesce((select m.confirmed_by from public.onboarding_milestone_confirmations m join public.business_ops_onboardings o on o.id=new.onboarding_id
   where m.organization_id=new.organization_id and m.user_id=o.employee_id and m.milestone_key=new.milestone_key and m.revoked_at is null),new.done_by);
 end if;
 if actor is null then return new; end if;
 if tg_op='UPDATE' and new.milestone_key is distinct from old.milestone_key and not public.business_ops_is_lead(new.organization_id) then raise exception 'FORBIDDEN'; end if;
 if tg_op='UPDATE' and new.milestone_key is not null and new.milestone_key=old.milestone_key and old.done_at is not null and new.done_at is null then
  select o.employee_id into v_employee from public.business_ops_onboardings o where o.id=new.onboarding_id;
  if exists(select 1 from public.onboarding_milestone_confirmations m where m.organization_id=new.organization_id and m.user_id=v_employee and m.milestone_key=new.milestone_key and m.revoked_at is null)
   and not public.onboarding_can_confirm(new.organization_id,actor,v_employee) then raise exception 'FORBIDDEN'; end if;
 end if;
 return new;
end $$;

-- Marca una tarea enlazada a partir de un hito ya confirmado. Exige evidencia si la tarea la pide.
create or replace function public.business_ops_milestone_mark(p_org uuid,p_employee uuid,p_key text,p_by uuid,p_at timestamptz) returns void
language sql security definer set search_path='' as $$
 with u as (
  update public.business_ops_onboarding_tasks t set done_at=p_at,done_by=p_by
  from public.business_ops_onboardings o
  where o.id=t.onboarding_id and o.organization_id=p_org and o.employee_id=p_employee and o.status='active'
   and t.organization_id=p_org and t.milestone_key=p_key and t.done_at is null and (not t.requires_evidence or t.evidence_path is not null)
  returning t.id)
 insert into public.business_ops_audit(organization_id,actor_id,resource_type,resource_id,action) select p_org,p_by,'business_ops_onboarding_tasks',u.id,'milestone_confirmed' from u
$$;

-- Operaciones → Personas.
create or replace function public.business_ops_milestone_from_task() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); v_employee uuid; v_status text; m public.onboarding_milestone_confirmations; n int;
begin
 if new.milestone_key is null then return null; end if;
 select o.employee_id,o.status into v_employee,v_status from public.business_ops_onboardings o where o.id=new.onboarding_id;
 -- Al crear o enlazar la tarea, un hito ya confirmado se refleja sin volver a capturarlo.
 if new.done_at is null and (tg_op='INSERT' or new.milestone_key is distinct from old.milestone_key) then
  select * into m from public.onboarding_milestone_confirmations c where c.organization_id=new.organization_id and c.user_id=v_employee and c.milestone_key=new.milestone_key and c.revoked_at is null;
  if m.id is not null then perform public.business_ops_milestone_mark(new.organization_id,v_employee,new.milestone_key,m.confirmed_by,now()); end if;
  return null;
 end if;
 if actor is null or tg_op='INSERT' or (new.done_at is null)=(old.done_at is null) then return null; end if;
 if not public.onboarding_can_confirm(new.organization_id,actor,v_employee) then return null; end if;
 if new.done_at is not null then
  insert into public.onboarding_milestone_confirmations(organization_id,user_id,milestone_key,confirmed_by)
  values(new.organization_id,v_employee,new.milestone_key,actor) on conflict do nothing;
 else
  update public.onboarding_milestone_confirmations set revoked_at=now(),revoked_by=actor
  where organization_id=new.organization_id and user_id=v_employee and milestone_key=new.milestone_key and revoked_at is null;
 end if;
 get diagnostics n=row_count;
 if n>0 then
  insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
  values(new.organization_id,actor,v_employee,case when new.done_at is not null then 'onboarding_milestone_confirmed' else 'onboarding_milestone_revoked' end,jsonb_build_object('milestone',new.milestone_key,'source','business_ops','task',new.id));
 end if;
 return null;
end $$;

-- Personas → Operaciones. Cubre set_onboarding_milestone y set_onboarding_milestone_v2 sin modificarlas.
create or replace function public.business_ops_task_from_milestone() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.revoked_at is null and tg_op='INSERT' then
  perform public.business_ops_milestone_mark(new.organization_id,new.user_id,new.milestone_key,new.confirmed_by,new.confirmed_at);
 elsif tg_op='UPDATE' and new.revoked_at is not null and old.revoked_at is null then
  -- Sólo se reabre lo que completó quien confirmó; el trabajo que otra persona marcó antes se conserva.
  with u as (
   update public.business_ops_onboarding_tasks t set done_at=null,done_by=null from public.business_ops_onboardings o
   where o.id=t.onboarding_id and o.organization_id=new.organization_id and o.employee_id=new.user_id and o.status='active'
    and t.organization_id=new.organization_id and t.milestone_key=new.milestone_key and t.done_at is not null and t.done_by=new.confirmed_by
   returning t.id)
  insert into public.business_ops_audit(organization_id,actor_id,resource_type,resource_id,action) select new.organization_id,new.revoked_by,'business_ops_onboarding_tasks',u.id,'milestone_revoked' from u;
 end if;
 return null;
end $$;

create trigger business_ops_milestone_guard before update on public.business_ops_onboarding_tasks for each row execute function public.business_ops_milestone_guard();
create trigger business_ops_milestone_sync after insert or update on public.business_ops_onboarding_tasks for each row execute function public.business_ops_milestone_from_task();
create trigger business_ops_milestone_sync after insert or update on public.onboarding_milestone_confirmations for each row execute function public.business_ops_task_from_milestone();

-- Estado de los hitos enlazados para la pantalla de Operaciones. Respeta la visibilidad de Personas:
-- sólo la propia persona o quien tiene acceso a ella recibe filas.
create or replace function public.business_ops_onboarding_milestones(p_onboarding uuid)
returns table(milestone_key text,confirmed boolean,confirmed_by uuid,confirmed_at timestamptz,can_confirm boolean)
language sql stable security definer set search_path='' as $$
 select t.milestone_key,c.id is not null,c.confirmed_by,c.confirmed_at,public.onboarding_can_confirm(o.organization_id,(select auth.uid()),o.employee_id)
 from public.business_ops_onboardings o
 join public.business_ops_onboarding_tasks t on t.onboarding_id=o.id and t.milestone_key is not null
 left join public.onboarding_milestone_confirmations c on c.organization_id=o.organization_id and c.user_id=o.employee_id and c.milestone_key=t.milestone_key and c.revoked_at is null
 where o.id=p_onboarding and public.business_ops_role(o.organization_id) is not null
  and (public.business_ops_is_lead(o.organization_id) or (select auth.uid()) in (o.employee_id,o.hr_owner_id,o.it_owner_id,o.manager_id))
  and (o.employee_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access a where a.organization_id=o.organization_id and a.viewer_id=(select auth.uid()) and a.target_id=o.employee_id))
$$;

-- Igual que antes, más la clave de hito de la plantilla (opcional).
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
  insert into public.business_ops_onboarding_tasks(organization_id,onboarding_id,title,phase,area,kind,owner_id,due_at,requires_evidence,milestone_key)
  values(p_org,ob,t->>'title',coalesce(t->>'phase','d30'),area,coalesce(t->>'kind','task'),
   case area when 'hr' then p_hr when 'it' then p_it when 'employee' then p_employee else p_manager end,
   (p_start+coalesce((t->>'offset_days')::int,case coalesce(t->>'phase','d30') when 'day1' then 0 when 'd30' then 30 when 'd60' then 60 else 90 end))::timestamptz+interval '18 hours',
   coalesce((t->>'requires_evidence')::boolean,false),nullif(t->>'milestone_key',''));
 end loop;
 return ob;
end $$;

revoke all on function public.business_ops_milestone_guard(),public.business_ops_milestone_mark(uuid,uuid,text,uuid,timestamptz),public.business_ops_milestone_from_task(),public.business_ops_task_from_milestone() from public,anon,authenticated,service_role;
revoke all on function public.business_ops_onboarding_milestones(uuid) from public,anon;
grant execute on function public.business_ops_onboarding_milestones(uuid) to authenticated;
