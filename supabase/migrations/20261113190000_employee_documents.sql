-- Archivero de documentos por persona (Garciloga).
-- Incluido en todos los planes: NO depende de un derecho comercial.
-- El archivero pertenece a un miembro de la empresa (organization_memberships), no a tt_employees.
--
-- Seguridad (mismo patrón que hr_employee_contracts):
--   * RLS activado y sin acceso para anon/authenticated: solo el servidor con service role.
--   * Las rutas del servidor vuelven a comprobar membresía, rol, equipo directo (reports_to) y visibilidad
--     en cada llamada.
--   * FKs compuestas por empresa y por dueño: impiden mezclar empresas o personas aunque falle la aplicación.
--   * Bitácora append-only, también para service_role.
--   * Bucket privado sin políticas en storage.objects: los navegadores no leen ni suben directo
--     salvo con una URL firmada de subida emitida por el servidor tras autorizar.

create table if not exists public.emp_doc_folders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  owner_user_id uuid not null,
  parent_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 80 and name !~ '[/\\[:cntrl:]]'),
  sort_order integer not null default 0,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint emp_doc_folders_owner_fk foreign key (organization_id, owner_user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade,
  unique (organization_id, owner_user_id, id),
  constraint emp_doc_folders_parent_fk foreign key (organization_id, owner_user_id, parent_id)
    references public.emp_doc_folders(organization_id, owner_user_id, id),
  check (parent_id is null or parent_id <> id)
);
create unique index if not exists emp_doc_folders_unique_name
  on public.emp_doc_folders (organization_id, owner_user_id,
    coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)))
  where archived_at is null;
create index if not exists emp_doc_folders_owner_idx
  on public.emp_doc_folders (organization_id, owner_user_id) where archived_at is null;

-- Profundidad máxima 3 y sin ciclos.
create or replace function public.emp_doc_folder_guard()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  depth integer := 1;
  cursor_id uuid := new.parent_id;
begin
  while cursor_id is not null loop
    if cursor_id = new.id then
      raise exception 'EMP_DOC_FOLDER_CYCLE' using errcode = '23514';
    end if;
    depth := depth + 1;
    if depth > 3 then
      raise exception 'EMP_DOC_FOLDER_TOO_DEEP' using errcode = '23514';
    end if;
    select parent_id into cursor_id from public.emp_doc_folders
      where id = cursor_id and organization_id = new.organization_id;
  end loop;
  return new;
end;
$$;
drop trigger if exists emp_doc_folder_guard_trg on public.emp_doc_folders;
create trigger emp_doc_folder_guard_trg before insert or update of parent_id
on public.emp_doc_folders for each row execute function public.emp_doc_folder_guard();
revoke all on function public.emp_doc_folder_guard() from public, anon, authenticated;

create table if not exists public.emp_doc_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  owner_user_id uuid not null,
  folder_id uuid,
  object_path text not null unique,
  filename text not null check (char_length(filename) between 1 and 200),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg', 'image/png', 'image/heic')),
  byte_size bigint not null check (byte_size between 1 and 52428800),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  uploaded_by uuid not null references auth.users(id),
  uploaded_by_role text not null check (uploaded_by_role in ('EMPLOYEE', 'MANAGER', 'ADMIN')),
  visibility text not null check (visibility in ('EMPLOYEE_VISIBLE', 'MANAGEMENT_ONLY')),
  visibility_changed_by uuid references auth.users(id),
  visibility_changed_at timestamptz,
  locked boolean not null default false,
  locked_by uuid references auth.users(id),
  note text check (note is null or char_length(note) <= 500),
  expires_on date,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id),
  constraint emp_doc_files_owner_fk foreign key (organization_id, owner_user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade,
  constraint emp_doc_files_folder_fk foreign key (organization_id, owner_user_id, folder_id)
    references public.emp_doc_folders(organization_id, owner_user_id, id),
  -- Tope por rol de quien sube: empleado 10 MB; team leader y admin 50 MB.
  constraint emp_doc_files_employee_limit check (uploaded_by_role <> 'EMPLOYEE' or byte_size <= 10485760),
  check ((deleted_at is null) = (deleted_by is null))
);
create index if not exists emp_doc_files_owner_idx
  on public.emp_doc_files (organization_id, owner_user_id, folder_id, created_at desc) where deleted_at is null;

-- Subidas pendientes de verificar (URL firmada emitida, objeto aún no validado).
create table if not exists public.emp_doc_pending_uploads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  owner_user_id uuid not null,
  folder_id uuid,
  object_path text not null unique,
  filename text not null check (char_length(filename) between 1 and 200),
  declared_mime text not null,
  declared_size bigint not null check (declared_size between 1 and 52428800),
  visibility text not null check (visibility in ('EMPLOYEE_VISIBLE', 'MANAGEMENT_ONLY')),
  note text check (note is null or char_length(note) <= 500),
  uploaded_by uuid not null references auth.users(id),
  uploaded_by_role text not null check (uploaded_by_role in ('EMPLOYEE', 'MANAGER', 'ADMIN')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  constraint emp_doc_pending_owner_fk foreign key (organization_id, owner_user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade
);
create index if not exists emp_doc_pending_expiry_idx on public.emp_doc_pending_uploads (expires_at);

create table if not exists public.emp_doc_activity (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  owner_user_id uuid not null,
  actor_id uuid not null references auth.users(id),
  actor_role text not null,
  action text not null check (action in (
    'UPLOADED', 'DOWNLOADED', 'VISIBILITY_CHANGED', 'LOCKED', 'UNLOCKED', 'MOVED', 'RENAMED', 'DELETED',
    'FOLDER_CREATED', 'FOLDER_RENAMED', 'FOLDER_ARCHIVED')),
  file_id uuid,
  folder_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists emp_doc_activity_owner_idx
  on public.emp_doc_activity (organization_id, owner_user_id, created_at desc);

alter table public.emp_doc_folders enable row level security;
alter table public.emp_doc_files enable row level security;
alter table public.emp_doc_pending_uploads enable row level security;
alter table public.emp_doc_activity enable row level security;
revoke all on public.emp_doc_folders from anon, authenticated;
revoke all on public.emp_doc_files from anon, authenticated;
revoke all on public.emp_doc_pending_uploads from anon, authenticated;
revoke all on public.emp_doc_activity from anon, authenticated;

-- Bitácora inmutable, incluso para service_role.
create or replace function public.emp_doc_activity_append_only()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  raise exception 'EMP_DOC_ACTIVITY_APPEND_ONLY' using errcode = '23514';
end;
$$;
drop trigger if exists emp_doc_activity_immutable on public.emp_doc_activity;
create trigger emp_doc_activity_immutable before update or delete
on public.emp_doc_activity for each row execute function public.emp_doc_activity_append_only();
drop trigger if exists emp_doc_activity_no_truncate on public.emp_doc_activity;
create trigger emp_doc_activity_no_truncate before truncate
on public.emp_doc_activity for each statement execute function public.emp_doc_activity_append_only();
revoke all on function public.emp_doc_activity_append_only() from public, anon, authenticated;

-- Lo que la persona sube nace visible para ella; lo que sube gestión nace "solo gestión".
-- Una vez que existe el documento, solo cambia visibilidad con auditoría (lo hace el servidor).
create or replace function public.emp_doc_files_identity_guard()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.owner_user_id <> old.owner_user_id
     or new.object_path <> old.object_path or new.sha256 <> old.sha256
     or new.byte_size <> old.byte_size or new.mime_type <> old.mime_type
     or new.uploaded_by <> old.uploaded_by or new.uploaded_by_role <> old.uploaded_by_role then
    raise exception 'EMP_DOC_FILE_IDENTITY_IMMUTABLE' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists emp_doc_files_identity_guard_trg on public.emp_doc_files;
create trigger emp_doc_files_identity_guard_trg before update on public.emp_doc_files
for each row execute function public.emp_doc_files_identity_guard();
revoke all on function public.emp_doc_files_identity_guard() from public, anon, authenticated;

-- Bucket privado. Sin políticas en storage.objects.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-documents', 'employee-documents', false, 52428800, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg', 'image/png', 'image/heic'])
on conflict (id) do nothing;

-- Retención: los documentos se conservan hasta 1 año después de la baja de la cuenta de la empresa.
-- Esta función solo LISTA qué objetos ya cumplieron el plazo; no borra nada. La fecha de baja de la cuenta
-- no se guarda hoy en `organizations`, así que quien la conozca la pasa como parámetro.
-- El proceso programado que elimina esos objetos queda pendiente y requiere autorización.
create or replace function public.emp_doc_retention_due(p_org uuid, p_account_closed_at timestamptz)
returns table (object_path text)
language sql stable security invoker set search_path = ''
as $$
  select f.object_path
  from public.emp_doc_files f
  where f.organization_id = p_org
    and p_account_closed_at is not null
    and p_account_closed_at + interval '1 year' <= now();
$$;
revoke all on function public.emp_doc_retention_due(uuid, timestamptz) from public, anon, authenticated;
