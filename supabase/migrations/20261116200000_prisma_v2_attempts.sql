-- Prisma · simulador v2: simulaciones guardadas. NO APLICADA: requiere revisión del owner.
-- Reglas que la base de datos hace cumplir aunque falle la aplicación:
--  * solo service_role escribe (la API valida sesión y reconstruye el estado con el motor);
--  * las acciones solo se agregan al final: el prefijo guardado no puede cambiar;
--  * una simulación terminada no se modifica; no existe borrado para la aplicación;
--  * una sola simulación abierta por persona y escenario;
--  * semilla, escenario, configuración y dueño son inmutables.
-- Rollback: supabase/rollbacks/20261116200000_prisma_v2_attempts.down.sql
create schema if not exists codezero_private;
create table if not exists codezero_private.prisma_v2_attempts (
 id text primary key check(id ~ '^[a-zA-Z0-9_-]{8,100}$'),
 owner_id uuid not null references public.profiles(id),
 scenario text not null check(scenario ~ '^[a-zA-Z0-9_-]{1,100}$'),
 version integer not null check(version >= 1),
 config jsonb not null check(jsonb_typeof(config)='object' and octet_length(config::text)<=2000),
 timers boolean not null,
 carry_from text references codezero_private.prisma_v2_attempts(id),
 actions jsonb not null default '[]'::jsonb check(jsonb_typeof(actions)='array' and jsonb_array_length(actions)<=200 and octet_length(actions::text)<=100000),
 revision bigint not null check(revision >= 1),
 node_started_at timestamptz not null,
 finished boolean not null default false,
 close text check(close is null or close ~ '^[a-zA-Z0-9_-]{1,100}$'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(finished = (close is not null))
);
create index if not exists prisma_v2_attempts_owner on codezero_private.prisma_v2_attempts(owner_id, created_at desc);
create index if not exists prisma_v2_attempts_carry_from on codezero_private.prisma_v2_attempts(carry_from) where carry_from is not null;
create unique index if not exists prisma_v2_attempts_one_open on codezero_private.prisma_v2_attempts(owner_id, scenario) where not finished;
alter table codezero_private.prisma_v2_attempts enable row level security;
revoke all on codezero_private.prisma_v2_attempts from public, anon, authenticated;
grant usage on schema codezero_private to service_role;
grant select, insert, update on codezero_private.prisma_v2_attempts to service_role;

-- Append-only y campos inmutables, también frente a service_role.
create or replace function codezero_private.prisma_v2_attempts_guard() returns trigger language plpgsql set search_path='' as $$
declare old_len int := jsonb_array_length(old.actions);
begin
 if old.finished then raise exception 'ATTEMPT_FINISHED' using errcode='55000'; end if;
 if new.id<>old.id or new.owner_id<>old.owner_id or new.scenario<>old.scenario or new.version<>old.version
    or new.config<>old.config or new.timers<>old.timers or new.carry_from is distinct from old.carry_from or new.created_at<>old.created_at
 then raise exception 'ATTEMPT_IMMUTABLE' using errcode='55000'; end if;
 if new.revision<>old.revision+1 or jsonb_array_length(new.actions)<>old_len+1
    or (old_len>0 and (select jsonb_agg(e order by i) from jsonb_array_elements(new.actions) with ordinality t(e,i) where i<=old_len)<>old.actions)
 then raise exception 'ATTEMPT_APPEND_ONLY' using errcode='55000'; end if;
 new.updated_at := now();
 return new;
end $$;
drop trigger if exists prisma_v2_attempts_guard on codezero_private.prisma_v2_attempts;
create trigger prisma_v2_attempts_guard before update on codezero_private.prisma_v2_attempts
 for each row execute function codezero_private.prisma_v2_attempts_guard();
create or replace function codezero_private.prisma_v2_attempts_no_delete() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'ATTEMPT_NOT_DELETABLE' using errcode='55000'; end $$;
drop trigger if exists prisma_v2_attempts_no_delete on codezero_private.prisma_v2_attempts;
create trigger prisma_v2_attempts_no_delete before delete on codezero_private.prisma_v2_attempts
 for each row execute function codezero_private.prisma_v2_attempts_no_delete();

create or replace function public.prisma_v2_attempt_store(p_actor uuid, p_action text, p_id text default null, p_expected bigint default null, p_attempt jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare n bigint; rows jsonb;
begin
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into rows
  from (select * from codezero_private.prisma_v2_attempts where owner_id=p_actor order by created_at desc limit 50) a;
  return jsonb_build_object('rows',rows);
 elsif p_action='read' then
  select to_jsonb(a) into rows from codezero_private.prisma_v2_attempts a where id=p_id and owner_id=p_actor;
  return jsonb_build_object('row',rows);
 elsif p_action='insert' then
  if p_attempt is null or p_attempt->>'id'<>p_id then raise exception 'INVALID_ATTEMPT' using errcode='22023'; end if;
  insert into codezero_private.prisma_v2_attempts(id,owner_id,scenario,version,config,timers,carry_from,actions,revision,node_started_at,finished,close)
  values(p_id,p_actor,p_attempt->>'scenario',(p_attempt->>'version')::int,p_attempt->'config',(p_attempt->>'timers')::boolean,
   nullif(p_attempt->>'carry_from',''),'[]'::jsonb,1,(p_attempt->>'node_started_at')::timestamptz,false,null)
  on conflict do nothing;
 elsif p_action='append' then
  update codezero_private.prisma_v2_attempts set actions=p_attempt->'actions',revision=p_expected+1,
   node_started_at=(p_attempt->>'node_started_at')::timestamptz,finished=(p_attempt->>'finished')::boolean,close=p_attempt->>'close'
  where id=p_id and owner_id=p_actor and revision=p_expected and not finished;
 else raise exception 'INVALID_ACTION' using errcode='22023';
 end if;
 get diagnostics n=row_count;
 return jsonb_build_object('applied',n=1);
end $$;
revoke all on function public.prisma_v2_attempt_store(uuid,text,text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.prisma_v2_attempt_store(uuid,text,text,bigint,jsonb) to service_role;
