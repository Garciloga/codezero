-- Desempeño · evidencias de objetivos (archivos privados) y rol de quien consulta un plan.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('perf-evidence','perf-evidence',false,10485760,array[
  'application/pdf','image/png','image/jpeg','image/webp','text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
-- Sin políticas para authenticated/anon en storage.objects de este bucket: solo el servidor (service_role)
-- sube y firma descargas de 60 s después de comprobar, con RLS de la persona, que puede leer el plan.

-- Rol efectivo de la persona sobre un plan: 'leader' (líder u owner/admin), 'subject', 'owner' (responsable) o null.
create or replace function public.perf_plan_viewer_role(p_plan uuid)
returns text language sql stable security definer set search_path='' as $$
  select codezero_private.perf_plan_role(p_plan)
$$;
revoke all on function public.perf_plan_viewer_role(uuid) from public, anon;
grant execute on function public.perf_plan_viewer_role(uuid) to authenticated;

-- ¿La persona actual lidera a p_subject (o es owner/admin)? Para mostrar solo acciones permitidas.
create or replace function public.perf_can_manage(p_org uuid, p_subject uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select codezero_private.perf_is_leader(p_org,p_subject) or codezero_private.perf_is_org_admin(p_org)
$$;
revoke all on function public.perf_can_manage(uuid,uuid) from public, anon;
grant execute on function public.perf_can_manage(uuid,uuid) to authenticated;
commit;
