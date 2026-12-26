-- Enterprise 860 · bloque 13: la bitácora de cada empresa no se edita ni se borra, y las
-- funciones de reportes de asistencia ya no dependen del search_path de quien las llama.

create function codezero_private.audit_log_append_only() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 raise exception 'AUDIT_LOG_APPEND_ONLY';
end $$;
revoke all on function codezero_private.audit_log_append_only() from public,anon,authenticated;

create trigger organization_audit_log_append_only before update or delete on public.organization_audit_log
for each row execute function codezero_private.audit_log_append_only();
create trigger organization_audit_log_no_truncate before truncate on public.organization_audit_log
for each statement execute function codezero_private.audit_log_append_only();

-- Ambas funciones ya usan nombres calificados; solo se fija el search_path (aviso del linter de Supabase).
alter function public.tt_report_verified_branch(uuid,uuid,date,date) set search_path='';
alter function public.tt_report_assignment_scope(uuid,date,date,uuid,uuid,uuid,boolean) set search_path='';
