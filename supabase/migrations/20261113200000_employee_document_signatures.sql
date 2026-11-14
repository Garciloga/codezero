-- Acuse de recibo y firma electrónica SIMPLE sobre documentos del archivero (Garciloga).
-- Incluido en todos los planes: no depende de un derecho comercial.
--
-- Qué es y qué NO es:
--   * ACKNOWLEDGE = "leí y acepto / recibí"; SIGN = firma electrónica simple (confirmación con sesión + nombre escrito).
--   * La evidencia ata la persona, la hora, el texto de consentimiento mostrado y el SHA-256 del documento.
--   * NO es firma electrónica avanzada (e.firma) ni constancia de conservación NOM-151. Esa capa queda como complemento
--     futuro de un proveedor certificado; el esquema deja `method` y `evidence` abiertos para sumarla sin migrar datos.
--
-- Seguridad (mismo patrón que emp_doc_*): RLS activado y sin acceso para anon/authenticated; solo el servidor con
-- service role, que vuelve a comprobar sesión, empresa, rol y equipo directo en cada llamada.

-- La FK compuesta necesita una clave única (empresa, dueño, id) en los archivos.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'emp_doc_files_org_owner_id_key') then
    alter table public.emp_doc_files
      add constraint emp_doc_files_org_owner_id_key unique (organization_id, owner_user_id, id);
  end if;
end $$;

create table if not exists public.emp_doc_signature_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  signer_user_id uuid not null,
  file_id uuid not null,
  kind text not null check (kind in ('ACKNOWLEDGE', 'SIGN')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  message text check (message is null or char_length(message) <= 500),
  -- Instantánea del documento al momento de pedir la firma: lo que se firma es ESTA versión.
  file_name text not null check (char_length(file_name) between 1 and 200),
  file_sha256 text not null check (file_sha256 ~ '^[a-f0-9]{64}$'),
  requested_by uuid not null references auth.users(id),
  requested_by_role text not null check (requested_by_role in ('MANAGER', 'ADMIN')),
  requested_at timestamptz not null default now(),
  due_on date,
  status text not null default 'PENDING' check (status in ('PENDING', 'COMPLETED', 'CANCELLED')),
  completed_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancelled_at timestamptz,
  constraint emp_doc_sigreq_signer_fk foreign key (organization_id, signer_user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade,
  constraint emp_doc_sigreq_file_fk foreign key (organization_id, signer_user_id, file_id)
    references public.emp_doc_files(organization_id, owner_user_id, id),
  unique (organization_id, signer_user_id, id),
  check ((status = 'COMPLETED') = (completed_at is not null)),
  check ((status = 'CANCELLED') = (cancelled_at is not null))
);
-- Una sola solicitud pendiente por documento y persona.
create unique index if not exists emp_doc_sigreq_one_pending
  on public.emp_doc_signature_requests (organization_id, signer_user_id, file_id) where status = 'PENDING';
create index if not exists emp_doc_sigreq_signer_idx
  on public.emp_doc_signature_requests (organization_id, signer_user_id, status, requested_at desc);
create index if not exists emp_doc_sigreq_org_pending_idx
  on public.emp_doc_signature_requests (organization_id, requested_at desc) where status = 'PENDING';

-- Evidencia de la firma. Una por solicitud. Inmutable.
create table if not exists public.emp_doc_signatures (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.emp_doc_signature_requests(id),
  organization_id uuid not null,
  signer_user_id uuid not null,
  file_id uuid not null,
  kind text not null check (kind in ('ACKNOWLEDGE', 'SIGN')),
  file_sha256 text not null check (file_sha256 ~ '^[a-f0-9]{64}$'),
  signer_display_name text not null check (char_length(signer_display_name) <= 200),
  typed_name text check (typed_name is null or char_length(btrim(typed_name)) between 2 and 120),
  consent_version text not null check (char_length(consent_version) between 1 and 40),
  consent_text text not null check (char_length(consent_text) between 1 and 1000),
  -- Hoy solo existe la confirmación con sesión. Otros métodos (código por correo, proveedor NOM-151) se agregan aquí.
  method text not null check (method in ('SESSION_CONFIRMATION')),
  ip text check (ip is null or char_length(ip) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  signed_at timestamptz not null default now(),
  constraint emp_doc_sig_signer_fk foreign key (organization_id, signer_user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade,
  check ((kind = 'SIGN') = (typed_name is not null))
);
create index if not exists emp_doc_sig_file_idx on public.emp_doc_signatures (organization_id, file_id);

alter table public.emp_doc_signature_requests enable row level security;
alter table public.emp_doc_signatures enable row level security;
revoke all on public.emp_doc_signature_requests from anon, authenticated;
revoke all on public.emp_doc_signatures from anon, authenticated;

-- La evidencia no se edita ni se borra, ni siquiera con service_role.
create or replace function public.emp_doc_signatures_append_only()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  raise exception 'EMP_DOC_SIGNATURE_APPEND_ONLY' using errcode = '23514';
end;
$$;
drop trigger if exists emp_doc_signatures_immutable on public.emp_doc_signatures;
create trigger emp_doc_signatures_immutable before update or delete
on public.emp_doc_signatures for each row execute function public.emp_doc_signatures_append_only();
drop trigger if exists emp_doc_signatures_no_truncate on public.emp_doc_signatures;
create trigger emp_doc_signatures_no_truncate before truncate
on public.emp_doc_signatures for each statement execute function public.emp_doc_signatures_append_only();
revoke all on function public.emp_doc_signatures_append_only() from public, anon, authenticated;

-- La solicitud: la identidad (a quién, qué versión) no cambia, y un estado final no se reabre.
create or replace function public.emp_doc_sigreq_guard()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.signer_user_id <> old.signer_user_id
     or new.file_id <> old.file_id or new.kind <> old.kind or new.file_sha256 <> old.file_sha256
     or new.file_name <> old.file_name or new.requested_by <> old.requested_by or new.requested_at <> old.requested_at then
    raise exception 'EMP_DOC_SIGREQ_IDENTITY_IMMUTABLE' using errcode = '23514';
  end if;
  if old.status <> 'PENDING' and (new.status <> old.status or new.completed_at is distinct from old.completed_at
     or new.cancelled_at is distinct from old.cancelled_at) then
    raise exception 'EMP_DOC_SIGREQ_FINAL' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists emp_doc_sigreq_guard_trg on public.emp_doc_signature_requests;
create trigger emp_doc_sigreq_guard_trg before update on public.emp_doc_signature_requests
for each row execute function public.emp_doc_sigreq_guard();
revoke all on function public.emp_doc_sigreq_guard() from public, anon, authenticated;

-- Nuevas acciones en la bitácora del archivero.
alter table public.emp_doc_activity drop constraint if exists emp_doc_activity_action_check;
alter table public.emp_doc_activity add constraint emp_doc_activity_action_check check (action in (
  'UPLOADED', 'DOWNLOADED', 'VISIBILITY_CHANGED', 'LOCKED', 'UNLOCKED', 'MOVED', 'RENAMED', 'DELETED',
  'FOLDER_CREATED', 'FOLDER_RENAMED', 'FOLDER_ARCHIVED',
  'SIGNATURE_REQUESTED', 'SIGNATURE_CANCELLED', 'SIGNED', 'ACKNOWLEDGED'));

-- Firmar es una sola operación atómica: bloquea la solicitud, comprueba que el documento sigue siendo la misma
-- versión (SHA-256), guarda la evidencia, cierra la solicitud y deja rastro en la bitácora.
create or replace function public.emp_doc_complete_signature(
  p_org uuid, p_request uuid, p_signer uuid, p_signer_name text, p_typed_name text,
  p_consent_version text, p_consent_text text, p_ip text, p_user_agent text, p_actor_role text)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  r public.emp_doc_signature_requests;
  f public.emp_doc_files;
  sig uuid;
begin
  select * into r from public.emp_doc_signature_requests
    where id = p_request and organization_id = p_org and signer_user_id = p_signer for update;
  if not found then
    raise exception 'EMP_DOC_SIGNATURE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if r.status <> 'PENDING' then
    raise exception 'EMP_DOC_SIGNATURE_NOT_PENDING' using errcode = '23514';
  end if;
  select * into f from public.emp_doc_files
    where id = r.file_id and organization_id = p_org and owner_user_id = p_signer and deleted_at is null;
  if not found or f.sha256 <> r.file_sha256 then
    raise exception 'EMP_DOC_SIGNATURE_FILE_CHANGED' using errcode = '23514';
  end if;
  if r.kind = 'SIGN' and (p_typed_name is null or char_length(btrim(p_typed_name)) < 2) then
    raise exception 'EMP_DOC_SIGNATURE_NAME_REQUIRED' using errcode = '23514';
  end if;
  insert into public.emp_doc_signatures (
    request_id, organization_id, signer_user_id, file_id, kind, file_sha256, signer_display_name, typed_name,
    consent_version, consent_text, method, ip, user_agent)
  values (
    r.id, p_org, p_signer, r.file_id, r.kind, r.file_sha256, left(coalesce(p_signer_name, ''), 200),
    case when r.kind = 'SIGN' then btrim(p_typed_name) else null end,
    p_consent_version, p_consent_text, 'SESSION_CONFIRMATION', left(p_ip, 64), left(p_user_agent, 300))
  returning id into sig;
  update public.emp_doc_signature_requests set status = 'COMPLETED', completed_at = now() where id = r.id;
  insert into public.emp_doc_activity (organization_id, owner_user_id, actor_id, actor_role, action, file_id, detail)
  values (p_org, p_signer, p_signer, coalesce(nullif(p_actor_role, ''), 'learner'),
    case when r.kind = 'SIGN' then 'SIGNED' else 'ACKNOWLEDGED' end, r.file_id,
    jsonb_build_object('requestId', r.id, 'sha256', r.file_sha256, 'filename', r.file_name));
  return sig;
end;
$$;
revoke all on function public.emp_doc_complete_signature(uuid, uuid, uuid, text, text, text, text, text, text, text)
  from public, anon, authenticated;
