-- Bloque 2 · AC-08 · Talleres guiados: sesión con facilitador, ejercicio, recursos y evidencia de
-- participación. Additive. Sin cobros. La evidencia (asistencia confirmada + ejercicio entregado)
-- es de participación: no acredita competencias, no emite certificados y no se comparte con empresas.

create table public.workshops(
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 60),
 title text not null check(length(title) between 3 and 120),
 description text not null check(length(description) between 20 and 2000),
 exercise text not null check(length(exercise) between 20 and 2000),
 resources jsonb not null default '[]'::jsonb check(jsonb_typeof(resources)='array' and jsonb_array_length(resources)<=10 and octet_length(resources::text)<=4000),
 starts_at timestamptz not null,
 duration_minutes integer not null check(duration_minutes between 15 and 480),
 capacity integer not null check(capacity between 1 and 500),
 meeting_url text check(meeting_url is null or (meeting_url ~ '^https://' and length(meeting_url)<=500)),
 facilitator_id uuid not null references public.profiles(id),
 state text not null default 'draft' check(state in('draft','published','cancelled','closed')),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index workshops_upcoming on public.workshops(starts_at) where state='published';

create table public.workshop_participants(
 workshop_id uuid not null references public.workshops(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 registered_at timestamptz not null default now(),
 cancelled_at timestamptz,
 exercise_response text check(length(exercise_response) between 20 and 6000),
 exercise_submitted_at timestamptz,
 attendance text not null default 'pending' check(attendance in('pending','attended','absent')),
 attendance_confirmed_by uuid references public.profiles(id),
 attendance_confirmed_at timestamptz,
 primary key(workshop_id,user_id)
);
create index workshop_participants_user on public.workshop_participants(user_id,registered_at desc);

alter table public.workshops enable row level security;
alter table public.workshop_participants enable row level security;
revoke all on public.workshops,public.workshop_participants from public,anon,authenticated;
-- Columnas explícitas: meeting_url nunca llega al cliente (un revoke de columna no anula un grant de tabla).
grant select(id,slug,title,description,exercise,resources,starts_at,duration_minutes,capacity,facilitator_id,state,created_at,updated_at) on public.workshops to authenticated;
grant select on public.workshop_participants to authenticated;
grant all on public.workshops,public.workshop_participants to service_role;
-- Alumnos activos ven talleres publicados o cerrados (sin borradores). El enlace de la sesión
-- se entrega solo desde el servidor a personas inscritas; la página no lo lee de esta tabla.
create policy workshops_visible on public.workshops for select to authenticated
using(state in('published','closed') and exists(select 1 from public.profiles where id=(select auth.uid()) and status='active'));
create policy workshop_participants_own on public.workshop_participants for select to authenticated
using(user_id=(select auth.uid()));

-- Inscripción idempotente con cupo bajo bloqueo: reinscribirse reactiva la fila, nunca duplica.
create function public.workshop_register(p_user uuid,p_workshop uuid,p_cancel boolean)
returns public.workshop_participants language plpgsql security invoker set search_path='' as $$
declare w public.workshops; r public.workshop_participants; taken integer;
begin
 if not exists(select 1 from public.profiles where id=p_user and status='active' and deleted_at is null) then raise exception 'INACTIVE_LEARNER'; end if;
 select * into w from public.workshops where id=p_workshop for update;
 if w.id is null or w.state<>'published' then raise exception 'NOT_OPEN'; end if;
 if w.starts_at<=now() then raise exception 'ALREADY_STARTED'; end if;
 if p_cancel then
  update public.workshop_participants set cancelled_at=coalesce(cancelled_at,now()) where workshop_id=p_workshop and user_id=p_user returning * into r;
  if r.workshop_id is null then raise exception 'NOT_REGISTERED'; end if;
  return r;
 end if;
 select * into r from public.workshop_participants where workshop_id=p_workshop and user_id=p_user;
 if r.workshop_id is not null and r.cancelled_at is null then return r; end if;
 select count(*) into taken from public.workshop_participants where workshop_id=p_workshop and cancelled_at is null;
 if taken>=w.capacity then raise exception 'FULL'; end if;
 insert into public.workshop_participants(workshop_id,user_id) values(p_workshop,p_user)
 on conflict(workshop_id,user_id) do update set cancelled_at=null,registered_at=now() returning * into r;
 return r;
end $$;

-- Ejercicio: solo personas inscritas, desde el inicio del taller hasta 7 días después.
create function public.workshop_submit_exercise(p_user uuid,p_workshop uuid,p_response text)
returns public.workshop_participants language plpgsql security invoker set search_path='' as $$
declare w public.workshops; r public.workshop_participants;
begin
 select * into w from public.workshops where id=p_workshop;
 if w.id is null or w.state not in('published','closed') then raise exception 'NOT_OPEN'; end if;
 if now()<w.starts_at or now()>w.starts_at+interval '7 days' then raise exception 'OUTSIDE_WINDOW'; end if;
 update public.workshop_participants set exercise_response=p_response,exercise_submitted_at=now()
 where workshop_id=p_workshop and user_id=p_user and cancelled_at is null returning * into r;
 if r.workshop_id is null then raise exception 'NOT_REGISTERED'; end if;
 return r;
end $$;

-- Asistencia: la confirma la persona facilitadora (o el dueño), nunca el propio participante.
create function public.workshop_confirm_attendance(p_actor uuid,p_workshop uuid,p_user uuid,p_attendance text)
returns public.workshop_participants language plpgsql security invoker set search_path='' as $$
declare w public.workshops; r public.workshop_participants;
begin
 select * into w from public.workshops where id=p_workshop;
 if w.id is null then raise exception 'NOT_FOUND'; end if;
 if p_actor=p_user then raise exception 'SELF_CONFIRMATION'; end if;
 if w.facilitator_id<>p_actor and not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active') then raise exception 'FORBIDDEN'; end if;
 if p_attendance not in('attended','absent') then raise exception 'INVALID_ATTENDANCE'; end if;
 if now()<w.starts_at then raise exception 'NOT_STARTED'; end if;
 update public.workshop_participants set attendance=p_attendance,attendance_confirmed_by=p_actor,attendance_confirmed_at=now()
 where workshop_id=p_workshop and user_id=p_user and cancelled_at is null returning * into r;
 if r.workshop_id is null then raise exception 'NOT_REGISTERED'; end if;
 return r;
end $$;

revoke all on function public.workshop_register(uuid,uuid,boolean),public.workshop_submit_exercise(uuid,uuid,text),public.workshop_confirm_attendance(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.workshop_register(uuid,uuid,boolean),public.workshop_submit_exercise(uuid,uuid,text),public.workshop_confirm_attendance(uuid,uuid,uuid,text) to service_role;
