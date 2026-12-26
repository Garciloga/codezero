-- Bloque 2 · AC-07 · Cursos publicados visibles para alumnos. Additive.
-- El catálogo editorial publicado vive aparte del catálogo en código: el servidor lee solo la versión
-- en estado «published» (service_role) y la muestra en /courses si GARCILOGA_PUBLISHED_COURSES=1.
-- Aquí solo se guarda el avance de lectura propio. Leer no acredita competencias ni emite certificados.

create table public.course_lesson_reads(
 user_id uuid not null references auth.users(id) on delete cascade,
 version_id uuid not null references public.course_draft_versions(id) on delete cascade,
 module_index integer not null check(module_index between 0 and 19),
 lesson_index integer not null check(lesson_index between 0 and 29),
 read_at timestamptz not null default now(),
 primary key(user_id,version_id,module_index,lesson_index)
);
create index course_lesson_reads_user on public.course_lesson_reads(user_id,version_id);

alter table public.course_lesson_reads enable row level security;
revoke all on public.course_lesson_reads from public,anon,authenticated;
grant select,delete on public.course_lesson_reads to authenticated;
grant all on public.course_lesson_reads to service_role;
create policy course_lesson_reads_own_read on public.course_lesson_reads for select to authenticated using(user_id=(select auth.uid()));
create policy course_lesson_reads_own_delete on public.course_lesson_reads for delete to authenticated using(user_id=(select auth.uid()));

-- Marcar lectura pasa por el servidor: comprueba que la versión siga publicada y que la lección exista.
create function public.mark_course_lesson_read(p_actor uuid,p_version uuid,p_module integer,p_lesson integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare v_content jsonb;
begin
 if p_actor is null or p_version is null or p_module is null or p_lesson is null then raise exception 'INVALID_READ'; end if;
 select content into v_content from public.course_draft_versions where id=p_version and state='published';
 if v_content is null then raise exception 'COURSE_UNAVAILABLE'; end if;
 if (v_content->'modules'->p_module->'lessons'->p_lesson) is null then raise exception 'LESSON_NOT_FOUND'; end if;
 insert into public.course_lesson_reads(user_id,version_id,module_index,lesson_index) values(p_actor,p_version,p_module,p_lesson)
  on conflict do nothing;
 return true;
end $$;
revoke all on function public.mark_course_lesson_read(uuid,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.mark_course_lesson_read(uuid,uuid,integer,integer) to service_role;
