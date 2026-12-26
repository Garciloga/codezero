-- Inscripción voluntaria a cursos (Garciloga). Aditiva sobre 20261025110000 (cursos publicados),
-- 20261025120000 (asignaciones) y 20261101230000 (cursos propios de la empresa).
--
--   * Una inscripción activa por persona y curso. Cada inscripción es una fila: la baja la cierra y reinscribirse
--     crea otra, así que las filas son su propio historial y no se editan ni se borran.
--   * El avance vive en las tablas de lectura y nunca se toca al darse de baja.
--   * Leer un curso publicado NO exige inscripción: quien ya tenía avance sigue igual.
--   * Un curso asignado por la empresa no admite baja voluntaria (ASSIGNED_BY_COMPANY).
--   * Cursos propios de la empresa: «Abierto a inscripción», apagado por defecto. Cerrar la inscripción no expulsa
--     a quien ya se inscribió.
--   * Los talleres (/workshops) ya tienen su inscripción y no cambian.

create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.course_drafts(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check (withdrawn_at is null or withdrawn_at >= enrolled_at)
);
create unique index course_enrollments_one_active on public.course_enrollments (user_id, course_id) where withdrawn_at is null;
create index course_enrollments_history on public.course_enrollments (user_id, course_id, enrolled_at desc);

alter table public.company_authored_courses add column if not exists open_enrollment boolean not null default false;

create table public.company_course_enrollments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  course_id uuid not null references public.company_authored_courses(id) on delete cascade,
  user_id uuid not null,
  enrolled_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  constraint company_course_enrollments_member_fk foreign key (organization_id, user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade,
  check (withdrawn_at is null or withdrawn_at >= enrolled_at)
);
create unique index company_course_enrollments_one_active on public.company_course_enrollments (organization_id, user_id, course_id) where withdrawn_at is null;
create index company_course_enrollments_course on public.company_course_enrollments (organization_id, course_id) where withdrawn_at is null;

-- Avance propio de quien se inscribió por su cuenta. El de una asignación sigue en company_course_lesson_reads.
create table public.company_course_own_reads (
  organization_id uuid not null,
  user_id uuid not null,
  course_id uuid not null references public.company_authored_courses(id) on delete cascade,
  lesson_index integer not null check (lesson_index between 0 and 11),
  marked_at timestamptz not null default now(),
  primary key (organization_id, user_id, course_id, lesson_index),
  constraint company_course_own_reads_member_fk foreign key (organization_id, user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade
);

alter table public.course_enrollments enable row level security;
alter table public.company_course_enrollments enable row level security;
alter table public.company_course_own_reads enable row level security;
revoke all on public.course_enrollments, public.company_course_enrollments, public.company_course_own_reads from public, anon, authenticated, service_role;
-- Sin DELETE ni para el servidor: solo se borran junto con la cuenta, la membresía o el curso.
grant select, insert, update on public.course_enrollments, public.company_course_enrollments to service_role;
grant select, insert, update, delete on public.company_course_own_reads to service_role;

-- Lo único que cambia en una inscripción es su baja, una sola vez.
create function public.course_enrollment_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if to_jsonb(new) - 'withdrawn_at' <> to_jsonb(old) - 'withdrawn_at' or old.withdrawn_at is not null then
    raise exception 'COURSE_ENROLLMENT_FINAL' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger course_enrollments_guard before update on public.course_enrollments for each row execute function public.course_enrollment_guard();
create trigger company_course_enrollments_guard before update on public.company_course_enrollments for each row execute function public.course_enrollment_guard();

-- ------------------------------------------------------------------ Cursos publicados de Garciloga
create function public.course_assigned_by_company(p_user uuid, p_course uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.organization_course_assignments a
    join public.organization_memberships m on m.organization_id = a.organization_id and m.user_id = a.user_id and m.active
    join public.organizations o on o.id = a.organization_id and o.active
    where a.user_id = p_user and a.course_id = p_course and a.revoked_at is null);
$$;

create function public.course_enroll(p_actor uuid, p_course uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.profiles where id = p_actor and status = 'active') then raise exception 'FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('course-enroll:' || p_actor || ':' || p_course, 0));
  select id into v_id from public.course_enrollments where user_id = p_actor and course_id = p_course and withdrawn_at is null;
  if v_id is not null then return v_id; end if; -- doble clic: misma inscripción
  if not exists (select 1 from public.course_draft_versions v join public.course_drafts d on d.id = v.course_id
    where v.course_id = p_course and v.state = 'published' and d.archived_at is null) then raise exception 'COURSE_UNAVAILABLE'; end if;
  if public.course_assigned_by_company(p_actor, p_course) then raise exception 'ASSIGNED_BY_COMPANY'; end if;
  insert into public.course_enrollments (user_id, course_id) values (p_actor, p_course) returning id into v_id;
  return v_id;
end $$;

create function public.course_withdraw(p_actor uuid, p_course uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = p_actor and status = 'active') then raise exception 'FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('course-enroll:' || p_actor || ':' || p_course, 0));
  if public.course_assigned_by_company(p_actor, p_course) then raise exception 'ASSIGNED_BY_COMPANY'; end if;
  update public.course_enrollments set withdrawn_at = now() where user_id = p_actor and course_id = p_course and withdrawn_at is null;
  return found; -- false: ya estaba dada de baja
end $$;

-- ------------------------------------------------------------------ Cursos propios de la empresa
create function public.company_course_member(p_org uuid, p_actor uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.organization_memberships m join public.profiles p on p.id = m.user_id
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_org and m.user_id = p_actor and m.active and o.active and p.status = 'active');
$$;

-- Lo cambia quien hoy administra el curso: su autor (si aún gestiona formación) o un owner/admin de la empresa.
create function public.company_course_set_open(p_org uuid, p_actor uuid, p_course uuid, p_open boolean) returns void
language plpgsql security invoker set search_path = '' as $$
declare c public.company_authored_courses; v_role text;
begin
  if p_open is null or not codezero_private.can_manage_training(p_org, p_actor) then raise exception 'FORBIDDEN'; end if;
  select role into v_role from public.organization_memberships where organization_id = p_org and user_id = p_actor and active;
  select * into c from public.company_authored_courses where id = p_course and organization_id = p_org for update;
  if c.id is null then raise exception 'NOT_FOUND'; end if;
  if c.created_by <> p_actor and v_role not in ('owner', 'admin') then raise exception 'FORBIDDEN'; end if;
  if c.open_enrollment = p_open then return; end if;
  update public.company_authored_courses set open_enrollment = p_open where id = c.id;
  insert into public.organization_audit_log (organization_id, actor_id, action, metadata)
    values (p_org, p_actor, case when p_open then 'company_course_enrollment_opened' else 'company_course_enrollment_closed' end, jsonb_build_object('course', c.id));
end $$;

create function public.company_course_enroll(p_org uuid, p_actor uuid, p_course uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not public.company_course_member(p_org, p_actor) then raise exception 'FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('company-course:' || p_course || ':' || p_actor, 0));
  select id into v_id from public.company_course_enrollments where organization_id = p_org and user_id = p_actor and course_id = p_course and withdrawn_at is null;
  if v_id is not null then return v_id; end if;
  if exists (select 1 from public.company_course_assignments where organization_id = p_org and user_id = p_actor and course_id = p_course and revoked_at is null)
    then raise exception 'ASSIGNED_BY_COMPANY'; end if;
  -- FOR SHARE: si alguien cierra la inscripción en este instante, uno espera al otro.
  perform 1 from public.company_authored_courses where id = p_course and organization_id = p_org and status = 'published' and open_enrollment for share;
  if not found then raise exception 'ENROLLMENT_CLOSED'; end if;
  -- Quien ya lo había leído por una asignación anterior continúa donde iba.
  insert into public.company_course_own_reads (organization_id, user_id, course_id, lesson_index, marked_at)
    select p_org, p_actor, p_course, r.lesson_index, min(r.marked_at) from public.company_course_lesson_reads r
    join public.company_course_assignments a on a.id = r.assignment_id
    where a.organization_id = p_org and a.user_id = p_actor and a.course_id = p_course
      and not exists (select 1 from public.company_course_own_reads o where o.organization_id = p_org and o.user_id = p_actor and o.course_id = p_course)
    group by r.lesson_index;
  insert into public.company_course_enrollments (organization_id, course_id, user_id) values (p_org, p_course, p_actor) returning id into v_id;
  return v_id;
end $$;

create function public.company_course_withdraw(p_org uuid, p_actor uuid, p_course uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.company_course_member(p_org, p_actor) then raise exception 'FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('company-course:' || p_course || ':' || p_actor, 0));
  if exists (select 1 from public.company_course_assignments where organization_id = p_org and user_id = p_actor and course_id = p_course and revoked_at is null)
    then raise exception 'ASSIGNED_BY_COMPANY'; end if;
  update public.company_course_enrollments set withdrawn_at = now()
    where organization_id = p_org and user_id = p_actor and course_id = p_course and withdrawn_at is null;
  return found;
end $$;

-- Marcar una lección estando inscrito por cuenta propia. Con asignación activa se usa company_course_mark.
create function public.company_course_own_mark(p_org uuid, p_actor uuid, p_course uuid, p_lesson integer, p_mark boolean) returns void
language plpgsql security invoker set search_path = '' as $$
declare c public.company_authored_courses;
begin
  if p_mark is null or not public.company_course_member(p_org, p_actor) then raise exception 'FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('company-course:' || p_course || ':' || p_actor, 0));
  if not exists (select 1 from public.company_course_enrollments where organization_id = p_org and user_id = p_actor and course_id = p_course and withdrawn_at is null)
    or exists (select 1 from public.company_course_assignments where organization_id = p_org and user_id = p_actor and course_id = p_course and revoked_at is null)
    then raise exception 'FORBIDDEN'; end if;
  select * into c from public.company_authored_courses where id = p_course and organization_id = p_org and status = 'published';
  if c.id is null or p_lesson is null or p_lesson < 0 or p_lesson >= jsonb_array_length(c.content->'lessons') then raise exception 'INVALID_LESSON'; end if;
  if p_mark then
    insert into public.company_course_own_reads (organization_id, user_id, course_id, lesson_index) values (p_org, p_actor, p_course, p_lesson) on conflict do nothing;
  else
    delete from public.company_course_own_reads where organization_id = p_org and user_id = p_actor and course_id = p_course and lesson_index = p_lesson;
  end if;
end $$;

-- El avance acompaña a la persona: al asignarle el curso pasa a la asignación; al retirarla, vuelve a ser propio.
create function public.company_course_carry_progress() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('company-course:' || new.course_id || ':' || new.user_id, 0));
  if tg_op = 'INSERT' then
    if new.revoked_at is null then
      insert into public.company_course_lesson_reads (assignment_id, lesson_index, marked_at)
        select new.id, lesson_index, marked_at from public.company_course_own_reads
        where organization_id = new.organization_id and user_id = new.user_id and course_id = new.course_id on conflict do nothing;
    end if;
  elsif old.revoked_at is null and new.revoked_at is not null then
    delete from public.company_course_own_reads where organization_id = new.organization_id and user_id = new.user_id and course_id = new.course_id;
    insert into public.company_course_own_reads (organization_id, user_id, course_id, lesson_index, marked_at)
      select new.organization_id, new.user_id, new.course_id, lesson_index, marked_at from public.company_course_lesson_reads where assignment_id = new.id;
  end if;
  return null;
end $$;
create trigger company_course_carry_progress after insert or update of revoked_at on public.company_course_assignments
  for each row execute function public.company_course_carry_progress();

revoke all on function public.course_enrollment_guard(), public.course_assigned_by_company(uuid, uuid), public.course_enroll(uuid, uuid), public.course_withdraw(uuid, uuid),
  public.company_course_member(uuid, uuid), public.company_course_set_open(uuid, uuid, uuid, boolean), public.company_course_enroll(uuid, uuid, uuid),
  public.company_course_withdraw(uuid, uuid, uuid), public.company_course_own_mark(uuid, uuid, uuid, integer, boolean), public.company_course_carry_progress()
  from public, anon, authenticated;
grant execute on function public.course_assigned_by_company(uuid, uuid), public.course_enroll(uuid, uuid), public.course_withdraw(uuid, uuid),
  public.company_course_member(uuid, uuid), public.company_course_set_open(uuid, uuid, uuid, boolean), public.company_course_enroll(uuid, uuid, uuid),
  public.company_course_withdraw(uuid, uuid, uuid), public.company_course_own_mark(uuid, uuid, uuid, integer, boolean) to service_role;
