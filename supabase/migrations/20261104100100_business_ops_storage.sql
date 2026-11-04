-- Bucket privado de Business Operations. Sin políticas para authenticated/anon:
-- toda subida/descarga pasa por el servidor, que primero verifica con la sesión del usuario (RLS)
-- que el recurso padre es visible/editable y luego usa una URL firmada de 60 s.
-- Ruta: {organization_id}/{resource_type}/{resource_id}/{object_id}
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('business-ops','business-ops',false,10485760,array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['application/pdf','image/png','image/jpeg','image/webp'];
