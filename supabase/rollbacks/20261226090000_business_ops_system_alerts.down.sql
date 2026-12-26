-- Reversa de 20261226090000. Quita el escaneo del sistema y restaura la función original del líder.
-- No borra avisos ya creados. Antes: revertir la app (el cron tolera que falte la función, sólo lo reporta).
drop function if exists public.business_ops_scan_alerts_system();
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
drop function if exists public.business_ops_scan_alerts_core(uuid);
drop function if exists public.business_ops_alert_notify(uuid,uuid,text,text,uuid,text);
