-- Comunicados Globales -> push móvil (opt-in). Ejecutar después de 20261106090000.
-- Reutiliza el outbox existente; NO envía a dispositivos sin consentimiento "operations".
-- Feature flag en servidor: GARCILOGA_ANNOUNCEMENT_PUSH=1 (activar solo tras validar migración y proveedor).
-- La función es SECURITY INVOKER: el trabajador necesita permisos explícitos aun con RLS bypass.
grant select on public.profiles,public.platform_announcements,public.mobile_devices,public.user_inbox_notifications to service_role;
grant insert on public.user_inbox_notifications to service_role;
grant usage on schema codezero_private to service_role;
grant execute on function codezero_private.announcement_audience_match(public.platform_announcements,uuid) to service_role;

-- Solo el worker con service_role puede generar las notificaciones silenciosas de transporte.
-- Límite y deduplicación por usuario+anuncio+versión; no se exponen títulos o cuerpos en FCM.
create function public.announcement_push_due(p_limit integer default 5000)
returns integer language plpgsql security invoker set search_path='' as $$
declare inserted integer;
begin
 if current_user <> 'service_role' then
  raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 with recipients as (
  select a.id announcement_id,a.version,p.id user_id
  from public.platform_announcements a cross join public.profiles p
  where a.status='published' and a.starts_at<=now()
   and (a.expires_at is null or a.expires_at>now())
   and codezero_private.announcement_audience_match(a,p.id)
   and exists(
    select 1 from public.mobile_devices d
    where d.user_id=p.id and d.revoked_at is null and d.push_token is not null
     and 'operations'=any(d.push_categories)
   )
   and not exists(
    select 1 from public.user_inbox_notifications n
    where n.user_id=p.id
     and n.dedupe_key='announcement-push:'||a.id::text||':v'||a.version::text
   )
  order by a.starts_at,a.id,p.id
  limit least(5000,greatest(1,coalesce(p_limit,5000)))
 )
 insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href)
 select r.user_id,'announcement-push:'||r.announcement_id::text||':v'||r.version::text,
  'operations','Comunicado de Garciloga','/notifications'
 from recipients r
 on conflict(user_id,dedupe_key) do nothing;
 get diagnostics inserted=row_count;
 return inserted;
end $$;
revoke all on function public.announcement_push_due(integer) from public,anon,authenticated;
grant execute on function public.announcement_push_due(integer) to service_role;

-- El worker revalida estado, versión, horario y audiencia al reclamar la entrega.
-- Con ello no se envía un push que quedó en cola tras cancelar/desactivar/editar el aviso.
create function codezero_private.announcement_push_eligible(p_key text,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select p_key not like 'announcement-push:%' or exists(
  select 1 from public.platform_announcements a
  where a.id::text=split_part(p_key,':',2)
   and p_key='announcement-push:'||a.id::text||':v'||a.version::text
   and a.status='published' and a.starts_at<=now()
   and (a.expires_at is null or a.expires_at>now())
   and codezero_private.announcement_audience_match(a,p_user)
 )
$$;
revoke all on function codezero_private.announcement_push_eligible(text,uuid) from public,anon,authenticated;
grant execute on function codezero_private.announcement_push_eligible(text,uuid) to service_role;

-- Conserva el contrato del claim M2; añade revalidación de consentimiento y comunicado.
create or replace function public.mobile_push_claim(p_limit integer default 50)
returns table(id uuid,lease uuid,platform text,push_token text,category text,href text,attempts integer)
language plpgsql security invoker set search_path='' as $$
begin
 -- Solo pendientes; no interrumpir trabajos ya reclamados por otro worker.
 update public.mobile_push_outbox o
 set state='skipped',lease=null,lease_until=null,updated_at=now()
 from public.mobile_devices d,public.user_inbox_notifications n
 where o.device_id=d.id and o.inbox_id=n.id
  and o.state in('queued','failed')
  and (d.revoked_at is not null or d.push_token is null
   or not coalesce(o.category=any(d.push_categories),false)
   or not codezero_private.announcement_push_eligible(n.dedupe_key,n.user_id));

 return query
 with picked as (
  update public.mobile_push_outbox o
  set state='sending',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',
   attempts=o.attempts+1,updated_at=now()
  where o.id in (
   select x.id from public.mobile_push_outbox x
   where (x.state in('queued','failed') and x.next_attempt_at<=now()
       or x.state='sending' and x.lease_until<now())
    and x.attempts<6
   order by x.next_attempt_at for update skip locked
   limit least(200,greatest(1,p_limit))
  )
  returning o.*
 )
 select p.id,p.lease,d.platform,d.push_token,p.category,n.href,p.attempts
 from picked p join public.mobile_devices d on d.id=p.device_id
 join public.user_inbox_notifications n on n.id=p.inbox_id
 where d.revoked_at is null and d.push_token is not null
  and coalesce(p.category=any(d.push_categories),false)
  and codezero_private.announcement_push_eligible(n.dedupe_key,n.user_id);

 -- Si el consentimiento o el aviso cambió durante el reclamo, no dejarlo en estado sending.
 update public.mobile_push_outbox o
 set state='skipped',lease=null,lease_until=null,updated_at=now()
 from public.mobile_devices d,public.user_inbox_notifications n
 where o.device_id=d.id and o.inbox_id=n.id and o.state='sending'
  and (d.revoked_at is not null or d.push_token is null
   or not coalesce(o.category=any(d.push_categories),false)
   or not codezero_private.announcement_push_eligible(n.dedupe_key,n.user_id));
end $$;
revoke all on function public.mobile_push_claim(integer) from public,anon,authenticated;
grant execute on function public.mobile_push_claim(integer) to service_role;
