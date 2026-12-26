-- Reversa de 20261226101000. Primero revertir la app. El avance de cursos publicados y de asignaciones no se toca.
-- Se pierden las inscripciones voluntarias y el avance propio en cursos de empresa sin asignación: respaldar antes.
drop trigger if exists company_course_carry_progress on public.company_course_assignments;
drop function if exists public.company_course_carry_progress();
drop function if exists public.company_course_own_mark(uuid, uuid, uuid, integer, boolean);
drop function if exists public.company_course_withdraw(uuid, uuid, uuid);
drop function if exists public.company_course_enroll(uuid, uuid, uuid);
drop function if exists public.company_course_set_open(uuid, uuid, uuid, boolean);
drop function if exists public.company_course_member(uuid, uuid);
drop function if exists public.course_withdraw(uuid, uuid);
drop function if exists public.course_enroll(uuid, uuid);
drop function if exists public.course_assigned_by_company(uuid, uuid);
drop table if exists public.company_course_own_reads;
drop table if exists public.company_course_enrollments;
drop table if exists public.course_enrollments;
drop function if exists public.course_enrollment_guard();
alter table public.company_authored_courses drop column if exists open_enrollment;
