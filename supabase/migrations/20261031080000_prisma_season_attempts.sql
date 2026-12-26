-- Prisma Evolution F2 season attempts · versioned by F4 integration.
-- Promoted from docs/prisma-evolution/migrations-draft/prisma_season_attempts.sql.
-- Reconciling: production and garciloga-qa already received the draft on owner request
-- (see docs/prisma-evolution/F2-NARRATIVA.md), so this version is idempotent and only
-- creates what is missing. It refuses to continue if an incompatible object exists.
-- Rollback: supabase/rollbacks/20261031080000_prisma_season_attempts.down.sql (QA only).
do $prisma_season_reconcile$
begin
 if to_regclass('codezero_private.prisma_season_attempts') is not null and not exists(
   select 1 from information_schema.columns where table_schema='codezero_private' and table_name='prisma_season_attempts' and column_name='runs' and data_type='jsonb')
 then raise exception 'PRISMA_SEASON_SCHEMA_INCOMPATIBLE_RECONCILE_FIRST' using errcode='55000';
 end if;
end
$prisma_season_reconcile$;

create schema if not exists codezero_private;
create table if not exists codezero_private.prisma_season_attempts (
 id text primary key check(id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 owner_id uuid not null references public.profiles(id),
 role text not null check(role in ('employee','team_leader','admin')),
 experience text not null check(experience in ('new','practiced','senior')),
 comparison_authorized boolean not null default false,
 revision bigint not null check(revision between 1 and 9007199254740991),
 runs jsonb not null check(jsonb_typeof(runs)='array' and jsonb_array_length(runs) between 1 and 200 and octet_length(runs::text)<=1000000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists prisma_season_attempts_owner on codezero_private.prisma_season_attempts(owner_id,id);
alter table codezero_private.prisma_season_attempts enable row level security;
revoke all on codezero_private.prisma_season_attempts from public,anon,authenticated;
grant usage on schema codezero_private to service_role;
grant select,insert,update on codezero_private.prisma_season_attempts to service_role;

create or replace function public.prisma_season_attempt_store(p_actor uuid,p_action text,p_id text,p_expected bigint default null,p_attempt jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved codezero_private.prisma_season_attempts%rowtype; n bigint;
begin
 if p_action='read' then
  select * into saved from codezero_private.prisma_season_attempts where id=p_id and owner_id=p_actor;
 elsif p_action='save' then
  if p_attempt is null or p_attempt->>'attemptId'<>p_id or (p_attempt->>'ownerId')::uuid<>p_actor then raise exception 'INVALID_ATTEMPT' using errcode='22023'; end if;
  if p_expected is null then
   insert into codezero_private.prisma_season_attempts(id,owner_id,role,experience,comparison_authorized,revision,runs)
   values(p_id,p_actor,p_attempt->>'role',p_attempt->>'experience',(p_attempt->>'comparisonAuthorized')::boolean,(p_attempt->>'revision')::bigint,p_attempt->'runs')
   on conflict(id) do nothing;
  else
   update codezero_private.prisma_season_attempts set revision=(p_attempt->>'revision')::bigint,runs=p_attempt->'runs',updated_at=now()
   where id=p_id and owner_id=p_actor and revision=p_expected and (p_attempt->>'revision')::bigint=p_expected+1;
  end if;
  get diagnostics n=row_count;
  return jsonb_build_object('applied',n=1);
 else raise exception 'INVALID_ACTION' using errcode='22023';
 end if;
 return jsonb_build_object('attempt',case when saved.id is null then null else jsonb_build_object(
  'attemptId',saved.id,'ownerId',saved.owner_id,'role',saved.role,'experience',saved.experience,
  'comparisonAuthorized',saved.comparison_authorized,'revision',saved.revision,'runs',saved.runs) end);
end $$;
revoke all on function public.prisma_season_attempt_store(uuid,text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.prisma_season_attempt_store(uuid,text,text,bigint,jsonb) to service_role;
