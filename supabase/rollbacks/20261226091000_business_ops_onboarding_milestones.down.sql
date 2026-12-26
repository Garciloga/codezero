-- Reversa de 20261226091000. Quita el enlace; conserva tareas, incorporaciones y confirmaciones de hitos.
-- Se pierde únicamente la columna milestone_key (qué tarea estaba enlazada a qué hito).
-- Primero revertir la app: las pantallas nuevas leen milestone_key.
drop trigger if exists business_ops_milestone_sync on public.onboarding_milestone_confirmations;
drop trigger if exists business_ops_milestone_sync on public.business_ops_onboarding_tasks;
drop trigger if exists business_ops_milestone_guard on public.business_ops_onboarding_tasks;
drop function if exists public.business_ops_onboarding_milestones(uuid);
drop function if exists public.business_ops_task_from_milestone();
drop function if exists public.business_ops_milestone_from_task();
drop function if exists public.business_ops_milestone_mark(uuid,uuid,text,uuid,timestamptz);
drop function if exists public.business_ops_milestone_guard();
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
drop index if exists public.business_ops_onboarding_tasks_milestone;
alter table public.business_ops_onboarding_tasks drop constraint if exists business_ops_onboarding_tasks_milestone_phase,drop column if exists milestone_key;
