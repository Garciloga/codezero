-- Bloque 2 · AC-08 · Recordatorios de talleres (Lote 2 de avisos). Additive.
-- Avisa a cada persona inscrita (sin cancelar) dentro de las 24 h previas al inicio: aviso en la app
-- y, si hay remitente configurado, correo por la cola común (notification_outbox). La clave de
-- deduplicación hace que repetir el trabajo nunca duplique avisos ni correos. Respeta preferencias
-- y supresiones existentes. No comparte el enlace de la sesión: ese solo lo entrega /workshops.

alter table public.notification_outbox drop constraint if exists notification_outbox_category_check;
alter table public.notification_outbox add constraint notification_outbox_category_check
 check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop'));
alter table public.user_inbox_notifications drop constraint if exists user_inbox_notifications_category_check;
alter table public.user_inbox_notifications add constraint user_inbox_notifications_category_check
 check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop'));
-- Las preferencias deben poder apagar las categorías que la app ofrece (incluye «operations», que faltaba).
alter table public.notice_preferences drop constraint if exists notice_preferences_disabled_types_check;
alter table public.notice_preferences add constraint notice_preferences_disabled_types_check
 check(disabled_types<@array['assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop']);

create function public.workshop_reminders(p_sender text,p_app_url text) returns integer
language plpgsql security invoker set search_path='' as $$
declare r record; n integer:=0; v_when text; v_href text;
begin
 for r in select w.id,w.title,w.starts_at,w.duration_minutes,p.user_id,u.email,u.email_confirmed_at
  from public.workshops w
  join public.workshop_participants p on p.workshop_id=w.id and p.cancelled_at is null
  join public.profiles pr on pr.id=p.user_id and pr.status='active' and pr.deleted_at is null
  join auth.users u on u.id=p.user_id
  where w.state='published' and w.starts_at between now() and now()+interval '24 hours'
  limit 2000 loop
  v_when:=to_char(r.starts_at at time zone 'America/Mexico_City','DD/MM/YYYY HH24:MI')||' (hora del centro de México)';
  -- El aviso en la app no admite «#» (restricción de href); el correo sí lleva el ancla del taller.
  v_href:='/workshops#w-'||r.id::text;
  if public.notify_in_app(r.user_id,'workshop:'||r.id::text||':24h','workshop','Tu taller «'||left(r.title,100)||'» empieza pronto','/workshops') is not null then n:=n+1; end if;
  if p_sender is not null and length(p_sender)>3 and p_app_url ~ '^https://' and r.email is not null and r.email_confirmed_at is not null then
   perform public.notify_email('workshop-mail:'||r.id::text||':'||r.user_id::text||':24h','workshop.reminder','workshop',r.user_id,r.email,p_sender,
    'Recordatorio: '||left(regexp_replace(r.title,'[\r\n]+',' ','g'),100),
    'Tu taller guiado «'||left(regexp_replace(r.title,'[\r\n]+',' ','g'),120)||'» empieza el '||v_when||' y dura '||r.duration_minutes||' minutos.'||chr(10)||chr(10)||
    'El enlace de la sesión aparece en '||rtrim(p_app_url,'/')||v_href||' desde 15 minutos antes del inicio.'||chr(10)||
    'Si ya no puedes asistir, cancela tu inscripción desde esa misma página para liberar tu lugar.');
  end if;
 end loop;
 return n;
end $$;
revoke all on function public.workshop_reminders(text,text) from public,anon,authenticated;
grant execute on function public.workshop_reminders(text,text) to service_role;

insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority) values('workshops.reminders',60,5,150) on conflict(kind) do nothing;
