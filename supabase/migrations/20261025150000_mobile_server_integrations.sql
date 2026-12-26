-- PR #220 · Integraciones de servidor de la app móvil. Additive y apagado por banderas en la app web.
-- M2  Push remoto: dispositivos por cuenta, consentimiento por categoría, revocación y cola de envío.
--     El aviso remoto nunca lleva contenido privado: título genérico y la ruta de la bandeja.
-- M7  Widget privado: token de alcance mínimo (solo hash en BD), caducidad ≤ 30 días, solo conteos.
-- M3/M12 Evidencia formal: foto/audio/video adjuntos a una entrega de práctica propia, en bucket privado,
--     con consentimiento y retención. Adjuntar no aprueba nada: la revisión humana existente decide.
-- M10 Sincronización offline: mutaciones idempotentes por id de cliente; el servidor manda (server-first).
-- Todas las escrituras pasan por funciones ejecutables solo por service_role con la identidad de la sesión.

-- ───────────── Dispositivos (M2 y M7) ─────────────
create table public.mobile_devices(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 platform text not null check(platform in('android','ios')),
 installation_id text not null check(installation_id ~ '^[A-Za-z0-9_-]{16,64}$'),
 push_token text check(push_token is null or (length(push_token) between 32 and 4096 and push_token !~ '[\s]')),
 push_categories text[] not null default '{}' check(push_categories<@array['assignment','review','weekly','invitation','ticket','message','mentoring','news','operations','workshop']),
 push_consent_at timestamptz,
 widget_token_hash text unique check(widget_token_hash is null or widget_token_hash ~ '^[0-9a-f]{64}$'),
 widget_consent_at timestamptz,
 widget_expires_at timestamptz,
 last_seen_at timestamptz,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,installation_id),
 check((push_token is null) or (push_consent_at is not null)),
 check((widget_token_hash is null) or (widget_consent_at is not null and widget_expires_at is not null))
);
create unique index mobile_devices_push_token on public.mobile_devices(push_token) where push_token is not null;
create index mobile_devices_user on public.mobile_devices(user_id) where revoked_at is null;

alter table public.mobile_devices enable row level security;
revoke all on public.mobile_devices from public,anon,authenticated;
grant all on public.mobile_devices to service_role;
-- La persona ve sus dispositivos, nunca el token push ni el hash del widget.
grant select(id,platform,installation_id,push_categories,push_consent_at,widget_consent_at,widget_expires_at,last_seen_at,revoked_at,created_at) on public.mobile_devices to authenticated;
create policy mobile_devices_own on public.mobile_devices for select to authenticated using(user_id=(select auth.uid()));

-- Registrar o rotar el token push con consentimiento. Un token que pasa a otra cuenta (cerrar sesión e
-- iniciar con otra) se retira de la anterior para que nunca reciba avisos ajenos.
create function public.mobile_register_push(p_user uuid,p_platform text,p_installation text,p_token text,p_categories text[]) returns uuid
language plpgsql security invoker set search_path='' as $$
declare v_id uuid;
begin
 if p_user is null or not exists(select 1 from public.profiles p where p.id=p_user and p.status='active' and p.deleted_at is null) then raise exception 'FORBIDDEN'; end if;
 if p_categories is null or cardinality(p_categories)=0 then raise exception 'CONSENT_REQUIRED'; end if;
 update public.mobile_devices set push_token=null,updated_at=now() where push_token=p_token and not(user_id=p_user and installation_id=p_installation);
 insert into public.mobile_devices(user_id,platform,installation_id,push_token,push_categories,push_consent_at,last_seen_at)
  values(p_user,p_platform,p_installation,p_token,p_categories,now(),now())
  on conflict(user_id,installation_id) do update set platform=excluded.platform,push_token=excluded.push_token,push_categories=excluded.push_categories,
   push_consent_at=coalesce(public.mobile_devices.push_consent_at,excluded.push_consent_at),last_seen_at=now(),revoked_at=null,updated_at=now()
  returning id into v_id;
 return v_id;
end $$;

-- Revocar push, widget o el dispositivo completo (también al cerrar sesión).
create function public.mobile_revoke(p_user uuid,p_installation text,p_scope text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if p_scope not in('push','widget','all') then raise exception 'INVALID_SCOPE'; end if;
 update public.mobile_devices set
  push_token=case when p_scope in('push','all') then null else push_token end,
  push_consent_at=case when p_scope in('push','all') then null else push_consent_at end,
  push_categories=case when p_scope in('push','all') then '{}' else push_categories end,
  widget_token_hash=case when p_scope in('widget','all') then null else widget_token_hash end,
  widget_consent_at=case when p_scope in('widget','all') then null else widget_consent_at end,
  widget_expires_at=case when p_scope in('widget','all') then null else widget_expires_at end,
  revoked_at=case when p_scope='all' then now() else revoked_at end,
  updated_at=now()
  where user_id=p_user and (p_installation is null or installation_id=p_installation);
 return found;
end $$;

-- Emitir token de widget: el servidor genera el secreto y aquí solo llega su hash.
create function public.mobile_issue_widget_token(p_user uuid,p_platform text,p_installation text,p_hash text,p_days integer) returns timestamptz
language plpgsql security invoker set search_path='' as $$
declare v_exp timestamptz;
begin
 if p_user is null or not exists(select 1 from public.profiles p where p.id=p_user and p.status='active' and p.deleted_at is null) then raise exception 'FORBIDDEN'; end if;
 if p_days is null or p_days not between 1 and 30 then raise exception 'INVALID_EXPIRY'; end if;
 v_exp:=now()+make_interval(days=>p_days);
 insert into public.mobile_devices(user_id,platform,installation_id,widget_token_hash,widget_consent_at,widget_expires_at,last_seen_at)
  values(p_user,p_platform,p_installation,p_hash,now(),v_exp,now())
  on conflict(user_id,installation_id) do update set platform=excluded.platform,widget_token_hash=excluded.widget_token_hash,
   widget_consent_at=now(),widget_expires_at=v_exp,last_seen_at=now(),revoked_at=null,updated_at=now();
 return v_exp;
end $$;

-- Resumen del widget: solo conteos y una fecha, sin nombres, títulos, calificaciones ni organización.
create function public.mobile_widget_summary(p_hash text)
returns table(pending_assignments integer,due_soon integer,next_due_at timestamptz,unread_notices integer)
language plpgsql security invoker set search_path='' as $$
declare d public.mobile_devices;
begin
 select * into d from public.mobile_devices m where m.widget_token_hash=p_hash and m.revoked_at is null and m.widget_expires_at>now();
 if d.id is null or not exists(select 1 from public.profiles p where p.id=d.user_id and p.status='active' and p.deleted_at is null) then raise exception 'INVALID_TOKEN'; end if;
 update public.mobile_devices set last_seen_at=now() where id=d.id;
 return query
 with mine as (
  select a.due_at from public.learning_assignments a
  join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.user_id and m.active
  where a.user_id=d.user_id
   and not exists(select 1 from public.learning_evidence e where e.organization_id=a.organization_id and e.user_id=a.user_id and e.activity_key=a.activity_key and e.completed)
 )
 select (select count(*)::integer from mine),
  (select count(*)::integer from mine where mine.due_at between now() and now()+interval '7 days'),
  (select min(mine.due_at) from mine where mine.due_at>=now()),
  (select count(*)::integer from public.user_inbox_notifications n where n.user_id=d.user_id and n.created_at>now()-interval '90 days'
    and not exists(select 1 from public.notice_read_states r where r.user_id=d.user_id and r.event_key='inbox:'||n.id::text));
end $$;

-- ───────────── Cola de push (M2) ─────────────
create table public.mobile_push_outbox(
 id uuid primary key default gen_random_uuid(),
 device_id uuid not null references public.mobile_devices(id) on delete cascade,
 inbox_id uuid not null references public.user_inbox_notifications(id) on delete cascade,
 category text not null,
 state text not null default 'queued' check(state in('queued','sending','sent','failed','dead','skipped')),
 attempts integer not null default 0 check(attempts between 0 and 10),
 next_attempt_at timestamptz not null default now(),
 lease uuid, lease_until timestamptz,
 provider_id text, last_error text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(device_id,inbox_id)
);
create index mobile_push_outbox_due on public.mobile_push_outbox(next_attempt_at) where state in('queued','failed','sending');
alter table public.mobile_push_outbox enable row level security;
revoke all on public.mobile_push_outbox from public,anon,authenticated;
grant all on public.mobile_push_outbox to service_role;

-- Cada aviso nuevo de la bandeja se encola para los dispositivos activos que aceptaron esa categoría.
create function codezero_private.enqueue_mobile_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.mobile_push_outbox(device_id,inbox_id,category)
 select d.id,new.id,new.category from public.mobile_devices d
 where d.user_id=new.user_id and d.revoked_at is null and d.push_token is not null and new.category=any(d.push_categories)
 on conflict do nothing;
 return new;
end $$;
revoke all on function codezero_private.enqueue_mobile_push() from public,anon,authenticated;
create trigger user_inbox_mobile_push after insert on public.user_inbox_notifications for each row execute function codezero_private.enqueue_mobile_push();

create function public.mobile_push_claim(p_limit integer default 50)
returns table(id uuid,lease uuid,platform text,push_token text,category text,href text,attempts integer)
language plpgsql security invoker set search_path='' as $$
begin
 return query
 with picked as (
  update public.mobile_push_outbox o set state='sending',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=o.attempts+1,updated_at=now()
  where o.id in(select x.id from public.mobile_push_outbox x where (x.state in('queued','failed') and x.next_attempt_at<=now() or x.state='sending' and x.lease_until<now()) and x.attempts<6
   order by x.next_attempt_at for update skip locked limit least(200,greatest(1,p_limit)))
  returning o.*
 )
 select p.id,p.lease,d.platform,d.push_token,p.category,n.href,p.attempts from picked p
 join public.mobile_devices d on d.id=p.device_id
 join public.user_inbox_notifications n on n.id=p.inbox_id
 where d.revoked_at is null and d.push_token is not null;
 -- Dispositivos revocados o sin token entre el encolado y el envío: se omiten sin contactar al proveedor.
 update public.mobile_push_outbox o set state='skipped',lease=null,lease_until=null,updated_at=now()
  from public.mobile_devices d where o.device_id=d.id and o.state='sending' and (d.revoked_at is not null or d.push_token is null);
end $$;

create function public.mobile_push_finish(p_id uuid,p_lease uuid,p_ok boolean,p_provider_id text,p_error text,p_retryable boolean,p_invalid_token boolean) returns text
language plpgsql security invoker set search_path='' as $$
declare o public.mobile_push_outbox; next_state text;
begin
 select * into o from public.mobile_push_outbox where id=p_id and lease=p_lease and state='sending' for update;
 if not found then return 'lease_lost'; end if;
 next_state:=case when p_ok then 'sent' when p_invalid_token or not p_retryable or o.attempts>=6 then 'dead' else 'failed' end;
 update public.mobile_push_outbox set state=next_state,provider_id=coalesce(left(p_provider_id,200),provider_id),last_error=case when p_ok then null else left(p_error,300) end,
  lease=null,lease_until=null,updated_at=now(),
  next_attempt_at=case when next_state='failed' then now()+least(interval '6 hours',interval '5 minutes'*power(3,o.attempts-1)) else next_attempt_at end
  where id=o.id;
 -- El proveedor dice que el token ya no existe: se retira para no volver a intentarlo.
 if p_invalid_token then update public.mobile_devices set push_token=null,updated_at=now() where id=o.device_id; end if;
 return next_state;
end $$;

-- ───────────── Evidencia formal desde el móvil (M3/M12) ─────────────
-- El teléfono sube directo con URL firmada a «staging/»; el servidor verifica, normaliza y mueve el archivo.
-- JPEG/PNG, audio/x-m4a y video/quicktime (iPhone) solo llegan a staging: el servidor detecta el contenedor
-- real por bytes; la foto final siempre se re-codifica a WebP.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('academic-mobile-evidence','academic-mobile-evidence',false,26214400,array['image/webp','image/jpeg','image/png','audio/webm','audio/mp4','audio/x-m4a','audio/ogg','video/webm','video/mp4','video/quicktime'])
 on conflict(id) do update set public=false,file_size_limit=26214400,allowed_mime_types=array['image/webp','image/jpeg','image/png','audio/webm','audio/mp4','audio/x-m4a','audio/ogg','video/webm','video/mp4','video/quicktime'];

create table public.learning_mobile_evidence(
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null,
 user_id uuid not null,
 organization_id uuid references public.organizations(id),
 kind text not null check(kind in('photo','audio','video')),
 mime text not null check(mime in('image/webp','audio/webm','audio/mp4','audio/ogg','video/webm','video/mp4')),
 bytes integer not null check(bytes between 1 and 26214400),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 storage_path text not null unique check(storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|webm|mp4|m4a|ogg)$'),
 note text check(length(note)<=500),
 consent_at timestamptz not null,
 retain_until timestamptz not null,
 withdrawn_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(submission_id,user_id) references public.learning_practice_submissions(id,user_id) on delete cascade
);
create index learning_mobile_evidence_submission on public.learning_mobile_evidence(submission_id) where withdrawn_at is null;
create index learning_mobile_evidence_retention on public.learning_mobile_evidence(retain_until);
alter table public.learning_mobile_evidence enable row level security;
revoke all on public.learning_mobile_evidence from public,anon,authenticated;
grant select on public.learning_mobile_evidence to authenticated;
grant all on public.learning_mobile_evidence to service_role;
create policy learning_mobile_evidence_own on public.learning_mobile_evidence for select to authenticated using(user_id=(select auth.uid()));

-- Adjuntar: solo a una entrega propia que aún no tiene revisión humana registrada, máximo 5 por entrega.
create function public.attach_mobile_evidence(p_user uuid,p_submission uuid,p_kind text,p_mime text,p_bytes integer,p_sha text,p_path text,p_note text,p_retain_days integer) returns uuid
language plpgsql security invoker set search_path='' as $$
declare s record; v_id uuid;
begin
 select x.id,x.organization_id into s from public.learning_practice_submissions x
  join public.profiles p on p.id=x.user_id and p.status='active' and p.deleted_at is null
  where x.id=p_submission and x.user_id=p_user for update of x;
 if s.id is null then raise exception 'SUBMISSION_NOT_FOUND'; end if;
 if exists(select 1 from public.learning_evidence_history h where h.submission_id=p_submission and h.review_source in('manager','admin')) then raise exception 'ALREADY_REVIEWED'; end if;
 if (select count(*) from public.learning_mobile_evidence e where e.submission_id=p_submission and e.withdrawn_at is null)>=5 then raise exception 'EVIDENCE_LIMIT'; end if;
 if p_retain_days is null or p_retain_days not between 30 and 730 then raise exception 'INVALID_RETENTION'; end if;
 insert into public.learning_mobile_evidence(submission_id,user_id,organization_id,kind,mime,bytes,sha256,storage_path,note,consent_at,retain_until)
  values(p_submission,p_user,s.organization_id,p_kind,p_mime,p_bytes,p_sha,p_path,nullif(trim(p_note),''),now(),now()+make_interval(days=>p_retain_days))
  returning id into v_id;
 return v_id;
end $$;

-- Retirar (la persona) antes de la revisión: conserva el registro, borra el archivo en el servidor.
create function public.withdraw_mobile_evidence(p_user uuid,p_evidence uuid) returns text
language plpgsql security invoker set search_path='' as $$
declare e public.learning_mobile_evidence;
begin
 select * into e from public.learning_mobile_evidence where id=p_evidence and user_id=p_user and withdrawn_at is null for update;
 if e.id is null then raise exception 'NOT_FOUND'; end if;
 if exists(select 1 from public.learning_evidence_history h where h.submission_id=e.submission_id and h.review_source in('manager','admin')) then raise exception 'ALREADY_REVIEWED'; end if;
 update public.learning_mobile_evidence set withdrawn_at=now() where id=e.id;
 return e.storage_path;
end $$;

-- ¿Puede este actor ver la evidencia? La persona, o quien puede gestionarla en la organización de la entrega.
create function public.can_view_mobile_evidence(p_actor uuid,p_evidence uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.learning_mobile_evidence e where e.id=p_evidence and e.withdrawn_at is null and e.retain_until>now() and (
  e.user_id=p_actor or (e.organization_id is not null and exists(
   select 1 from codezero_private.organization_access v join public.organization_memberships m on m.organization_id=v.organization_id and m.user_id=v.viewer_id and m.active
   where v.organization_id=e.organization_id and v.viewer_id=p_actor and v.target_id=e.user_id and v.can_manage))))
$$;

-- ───────────── Sincronización offline idempotente (M10) ─────────────
create table public.mobile_sync_mutations(
 user_id uuid not null references public.profiles(id) on delete cascade,
 mutation_id text not null check(mutation_id ~ '^[A-Za-z0-9_-]{16,64}$'),
 kind text not null check(kind in('practice_progress')),
 status text not null check(status in('pending','applied','conflict','failed')),
 result_revision bigint,
 created_at timestamptz not null default now(),
 primary key(user_id,mutation_id)
);
create index mobile_sync_mutations_age on public.mobile_sync_mutations(created_at);
alter table public.mobile_sync_mutations enable row level security;
revoke all on public.mobile_sync_mutations from public,anon,authenticated;
grant all on public.mobile_sync_mutations to service_role;

revoke all on function public.mobile_register_push(uuid,text,text,text,text[]),public.mobile_revoke(uuid,text,text),public.mobile_issue_widget_token(uuid,text,text,text,integer),
 public.mobile_widget_summary(text),public.mobile_push_claim(integer),public.mobile_push_finish(uuid,uuid,boolean,text,text,boolean,boolean),
 public.attach_mobile_evidence(uuid,uuid,text,text,integer,text,text,text,integer),public.withdraw_mobile_evidence(uuid,uuid),public.can_view_mobile_evidence(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mobile_register_push(uuid,text,text,text,text[]),public.mobile_revoke(uuid,text,text),public.mobile_issue_widget_token(uuid,text,text,text,integer),
 public.mobile_widget_summary(text),public.mobile_push_claim(integer),public.mobile_push_finish(uuid,uuid,boolean,text,text,boolean,boolean),
 public.attach_mobile_evidence(uuid,uuid,text,text,integer,text,text,text,integer),public.withdraw_mobile_evidence(uuid,uuid),public.can_view_mobile_evidence(uuid,uuid) to service_role;

insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority) values('push.dispatch',5,1,120),('evidence.retention',1440,300,250) on conflict(kind) do nothing;
