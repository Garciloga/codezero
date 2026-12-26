-- Business Operations · alertas automáticas. Aditiva: no crea ni borra tablas ni datos.
-- Un solo núcleo de reglas para el botón del líder y para el cron. El núcleo no es ejecutable por la API.
-- Reversa: supabase/rollbacks/20261226090000_business_ops_system_alerts.down.sql

-- Aviso del sistema. Devuelve 1 sólo si se creó. Nunca avisa a quien ya no es miembro activo,
-- ni a la persona que está ejecutando la revisión. business_ops_notifications_dedupe impide repetir en el día.
create or replace function public.business_ops_alert_notify(p_org uuid,p_to uuid,p_kind text,p_rtype text,p_rid uuid,p_title text) returns int
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if p_to is null or p_to is not distinct from (select auth.uid()) then return 0; end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_to and m.active) then return 0; end if;
 insert into public.business_ops_notifications(organization_id,recipient_id,kind,resource_type,resource_id,title)
 values(p_org,p_to,p_kind,p_rtype,p_rid,left(p_title,200)) on conflict do nothing;
 get diagnostics n=row_count; return n;
end $$;

-- Reglas de plazos de UNA empresa. Máximo un aviso por persona, elemento y día.
-- Devuelve los elementos vencidos revisados, igual que la función original.
create or replace function public.business_ops_scan_alerts_core(p_org uuid) returns table(items int,notices int)
language plpgsql security definer set search_path='' as $$
declare r record;
begin
 items:=0; notices:=0;
 -- Tareas: se escala una vez por día natural (no por 24 h exactas: el cron no corre siempre al mismo segundo).
 for r in select t.id,t.title,t.assignee_id,t.created_by from public.business_ops_tasks t
  left join public.business_ops_workflows w on w.id=t.workflow_id
  where t.organization_id=p_org and t.status not in ('done','cancelled') and t.due_at<now()
   and (t.escalated_at is null or t.escalated_at::date<current_date) and w.status is distinct from 'cancelled'
  order by t.id for update of t skip locked loop
  update public.business_ops_tasks set escalation_level=least(escalation_level+1,5),escalated_at=now() where id=r.id;
  notices:=notices+public.business_ops_alert_notify(p_org,r.assignee_id,'task.overdue','task',r.id,'Tarea vencida: '||r.title);
  if r.created_by is distinct from r.assignee_id then
   notices:=notices+public.business_ops_alert_notify(p_org,r.created_by,'task.escalated','task',r.id,'Escalación: '||r.title);
  end if;
  items:=items+1;
 end loop;
 for r in select id,title,to_user,from_user from public.business_ops_handoffs where organization_id=p_org and status in ('sent','incomplete','accepted') and due_at<now() loop
  notices:=notices+public.business_ops_alert_notify(p_org,r.to_user,'handoff.overdue','handoff',r.id,'Transferencia vencida: '||r.title)
   +public.business_ops_alert_notify(p_org,r.from_user,'handoff.overdue','handoff',r.id,'Transferencia vencida: '||r.title);
  items:=items+1;
 end loop;
 for r in select t.id,t.title,t.owner_id from public.business_ops_onboarding_tasks t
  join public.business_ops_onboardings o on o.id=t.onboarding_id and o.status='active'
  where t.organization_id=p_org and t.done_at is null and t.due_at<now() loop
  notices:=notices+public.business_ops_alert_notify(p_org,r.owner_id,'onboarding.task_overdue','onboarding_task',r.id,'Incorporación vencida: '||r.title);
  items:=items+1;
 end loop;
 for r in select id,title,owner_id from public.business_ops_articles where organization_id=p_org and status='published' and review_due_at<current_date loop
  notices:=notices+public.business_ops_alert_notify(p_org,r.owner_id,'knowledge.review_due','article',r.id,'Revisión pendiente: '||r.title);
  items:=items+1;
 end loop;
 return next;
end $$;

-- Botón del líder: mismo control de acceso, misma firma y mismos permisos de siempre.
create or replace function public.business_ops_scan_alerts(p_org uuid) returns int
language plpgsql security definer set search_path='' as $$
begin
 if not public.business_ops_is_lead(p_org) then raise exception 'FORBIDDEN'; end if;
 return (select c.items from public.business_ops_scan_alerts_core(p_org) c);
end $$;

-- Sistema (cron): recorre las empresas activas con Operaciones habilitado.
-- Cada empresa corre en su propia subtransacción: si una falla, se revierte sólo ella y siguen las demás.
create or replace function public.business_ops_scan_alerts_system()
returns table(organization_id uuid,items int,notices int,error_code text)
language plpgsql security definer set search_path='' as $$
declare o record; c record;
begin
 for o in select e.organization_id id from public.business_module_entitlements e
  join public.organizations g on g.id=e.organization_id and g.active where e.operations_enabled order by e.organization_id loop
  organization_id:=o.id; items:=0; notices:=0; error_code:=null;
  begin
   select * into c from public.business_ops_scan_alerts_core(o.id);
   items:=c.items; notices:=c.notices;
  exception when others then error_code:=sqlstate;
  end;
  return next;
 end loop;
end $$;

revoke all on function public.business_ops_alert_notify(uuid,uuid,text,text,uuid,text),public.business_ops_scan_alerts_core(uuid) from public,anon,authenticated,service_role;
revoke all on function public.business_ops_scan_alerts_system() from public,anon,authenticated;
grant execute on function public.business_ops_scan_alerts_system() to service_role;
revoke all on function public.business_ops_scan_alerts(uuid) from public,anon;
grant execute on function public.business_ops_scan_alerts(uuid) to authenticated;
