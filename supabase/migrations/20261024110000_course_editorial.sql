-- Bloque 2 · AC-07 · Editor y aprobaciones de cursos con versionado, roles y cola editorial. Additive.
-- Interno de Garciloga: el acceso pasa por el servidor (service_role) tras requireInternalPermission;
-- ningún cliente lee ni escribe estas tablas. Publicar NO muestra el curso a alumnos todavía:
-- solo marca la versión aprobada vigente para una integración posterior con el catálogo.

-- Dos permisos nuevos, concedidos persona por persona por el dueño (los roles aprobados no cambian).
alter table public.platform_permission_overrides drop constraint if exists platform_permission_overrides_permission_key_check;
alter table public.platform_permission_overrides add constraint platform_permission_overrides_permission_key_check check(permission_key in(
 'staff.view','finance.view','finance.write','finance.export','finance.tax_review',
 'support.view','support.reply','cs.view','sales.view','marketing.view',
 'academic.view','academic.edit','academic.approve','engineering.view','security.audit',
 'customer.learning.view','customer.community.write'));

create table public.course_drafts(
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 60),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 archived_at timestamptz
);

-- Cada versión es inmutable una vez enviada a revisión: editar después crea otra versión.
create table public.course_draft_versions(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.course_drafts(id) on delete cascade,
 version integer not null check(version between 1 and 10000),
 content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<=200000),
 content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'),
 author_id uuid not null references public.profiles(id),
 state text not null default 'draft' check(state in('draft','in_review','changes_requested','approved','published','superseded')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(course_id,version)
);
-- Como máximo una versión en edición/revisión y una publicada por curso.
create unique index course_versions_one_open on public.course_draft_versions(course_id) where state in('draft','in_review','changes_requested','approved');
create unique index course_versions_one_published on public.course_draft_versions(course_id) where state='published';
create index course_versions_queue on public.course_draft_versions(state,updated_at) where state='in_review';

create table public.course_editorial_events(
 id uuid primary key default gen_random_uuid(),
 version_id uuid not null references public.course_draft_versions(id) on delete cascade,
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in('create','save','submit','approve','request_changes','reopen','publish')),
 from_state text, to_state text not null,
 note text check(length(note)<=4000),
 created_at timestamptz not null default now()
);
create index course_editorial_events_version on public.course_editorial_events(version_id,created_at);

alter table public.course_drafts enable row level security;
alter table public.course_draft_versions enable row level security;
alter table public.course_editorial_events enable row level security;
revoke all on public.course_drafts,public.course_draft_versions,public.course_editorial_events from public,anon,authenticated;
grant all on public.course_drafts,public.course_draft_versions,public.course_editorial_events to service_role;

-- Defensa en profundidad: la app ya exige academic.edit/approve; aquí solo dueño o personal interno activo.
create function codezero_private.is_editorial_staff(p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.deleted_at is null
  and (p.role='owner' or exists(select 1 from public.platform_staff s where s.user_id=p_actor and s.active)))
$$;
revoke all on function codezero_private.is_editorial_staff(uuid) from public,anon,authenticated;
grant execute on function codezero_private.is_editorial_staff(uuid) to service_role;

-- Transición atómica con bloqueo y estado esperado (evita pisar cambios de otra pestaña o persona).
-- Regla de cuatro ojos: nadie que haya escrito en una versión puede aprobarla, devolverla ni publicarla.
create function public.course_editorial_transition(p_actor uuid,p_version uuid,p_action text,p_expected text,p_note text)
returns public.course_draft_versions language plpgsql security invoker set search_path='' as $$
declare v public.course_draft_versions; target text;
begin
 if not codezero_private.is_editorial_staff(p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into v from public.course_draft_versions where id=p_version for update;
 if v.id is null then raise exception 'NOT_FOUND'; end if;
 if v.state<>p_expected then raise exception 'STALE_STATE'; end if;
 target:=case
  when p_action='submit' and v.state in('draft','changes_requested') then 'in_review'
  when p_action='approve' and v.state='in_review' then 'approved'
  when p_action='request_changes' and v.state='in_review' then 'changes_requested'
  when p_action='reopen' and v.state='changes_requested' then 'draft'
  when p_action='publish' and v.state='approved' then 'published'
  else null end;
 if target is null then raise exception 'INVALID_TRANSITION'; end if;
 if p_action in('approve','request_changes','publish') and exists(select 1 from public.course_editorial_events e
   where e.version_id=v.id and e.actor_id=p_actor and e.action in('create','save')) then raise exception 'FOUR_EYES'; end if;
 if p_action='request_changes' and coalesce(length(trim(p_note)),0)<20 then raise exception 'NOTE_REQUIRED'; end if;
 if target='published' then
  update public.course_draft_versions set state='superseded',updated_at=now() where course_id=v.course_id and state='published';
 end if;
 update public.course_draft_versions set state=target,updated_at=now() where id=v.id returning * into v;
 insert into public.course_editorial_events(version_id,actor_id,action,from_state,to_state,note) values(v.id,p_actor,p_action,p_expected,target,nullif(trim(p_note),''));
 return v;
end $$;

-- Guardar contenido: solo en borrador; si el curso no tiene versión abierta, crea la siguiente.
create function public.course_editorial_save(p_actor uuid,p_course uuid,p_content jsonb,p_hash text,p_expected_hash text)
returns public.course_draft_versions language plpgsql security invoker set search_path='' as $$
declare v public.course_draft_versions; next_version integer;
begin
 if not codezero_private.is_editorial_staff(p_actor) then raise exception 'FORBIDDEN'; end if;
 perform 1 from public.course_drafts where id=p_course and archived_at is null for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 select * into v from public.course_draft_versions where course_id=p_course and state in('draft','in_review','changes_requested','approved') for update;
 if v.id is not null then
  if v.state='changes_requested' then raise exception 'REOPEN_REQUIRED'; end if;
  if v.state<>'draft' then raise exception 'LOCKED_FOR_REVIEW'; end if;
  if v.content_hash<>coalesce(p_expected_hash,'') then raise exception 'STALE_CONTENT'; end if;
  update public.course_draft_versions set content=p_content,content_hash=p_hash,author_id=p_actor,updated_at=now() where id=v.id returning * into v;
  insert into public.course_editorial_events(version_id,actor_id,action,from_state,to_state) values(v.id,p_actor,'save','draft','draft');
  return v;
 end if;
 select coalesce(max(version),0)+1 into next_version from public.course_draft_versions where course_id=p_course;
 insert into public.course_draft_versions(course_id,version,content,content_hash,author_id) values(p_course,next_version,p_content,p_hash,p_actor) returning * into v;
 insert into public.course_editorial_events(version_id,actor_id,action,from_state,to_state) values(v.id,p_actor,'create',null,'draft');
 return v;
end $$;

revoke all on function public.course_editorial_transition(uuid,uuid,text,text,text),public.course_editorial_save(uuid,uuid,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.course_editorial_transition(uuid,uuid,text,text,text),public.course_editorial_save(uuid,uuid,jsonb,text,text) to service_role;
