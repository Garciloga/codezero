-- Versioned Detroid SQL. Review in isolated QA before deployment; DO NOT auto-deploy.
-- Personal attempts first. Corporate naming/leader permissions need a separate
-- reconciled policy; corporate contexts fail closed in this adapter.
create schema if not exists codezero_private;
create table if not exists codezero_private.detroid_attempts (
 id text primary key check(id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 owner_id uuid not null references public.profiles(id),
 scenario_id text not null check(scenario_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 scenario_version integer not null check(scenario_version > 0),
 company text not null check(char_length(btrim(company)) between 1 and 80 and company !~ '[[:cntrl:]<>]'),
 revision bigint not null default 0 check(revision between 0 and 9007199254740991),
 commands jsonb not null default '[]' check(jsonb_typeof(commands)='array' and jsonb_array_length(commands)<=5000 and octet_length(commands::text)<=1000000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists detroid_attempts_owner on codezero_private.detroid_attempts(owner_id,id);
alter table codezero_private.detroid_attempts enable row level security;
revoke all on codezero_private.detroid_attempts from public,anon,authenticated;
grant usage on schema codezero_private to service_role;
grant select,insert,update on codezero_private.detroid_attempts to service_role;
-- No client policies: writes require engine replay in the trusted application.

create or replace function public.detroid_attempt_store(p_actor uuid,p_action text,p_id text,p_expected bigint default null,p_attempt jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 saved codezero_private.detroid_attempts%rowtype;
 applied boolean := false;
 next_commands jsonb;
begin
 -- Lock the live profile until commit, so deactivation cannot race a write.
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_id is null or p_id !~ '^[a-zA-Z0-9_-]{1,100}$' then raise exception 'INVALID_ID'; end if;
 if p_action='read' then
  select * into saved from codezero_private.detroid_attempts where id=p_id and owner_id=p_actor;
  if not found then return jsonb_build_object('applied',false,'attempt',null); end if;
 elsif p_action in ('insert','compare_and_swap') then
  if p_attempt is null or jsonb_typeof(p_attempt)<>'object'
   or p_attempt->>'id' is distinct from p_id
   or p_attempt->>'ownerId' is distinct from p_actor::text
   or p_attempt->'organizationId' is distinct from 'null'::jsonb
   or jsonb_typeof(p_attempt->'commands') is distinct from 'array'
   or jsonb_typeof(p_attempt->'company') is distinct from 'string'
   or jsonb_typeof(p_attempt->'revision') is distinct from 'number'
   then raise exception 'INVALID_ATTEMPT'; end if;
  next_commands=p_attempt->'commands';
  if p_action='insert' then
   if p_attempt->>'revision'<>'0' or next_commands<>'[]'::jsonb then raise exception 'INVALID_INITIAL_ATTEMPT'; end if;
   insert into codezero_private.detroid_attempts(id,owner_id,scenario_id,scenario_version,company)
   values(p_id,p_actor,p_attempt->>'scenarioId',(p_attempt->>'scenarioVersion')::integer,p_attempt->>'company')
   on conflict(id) do nothing returning * into saved;
   applied=found;
   if not applied then return jsonb_build_object('applied',false,'attempt',null); end if;
  else
   select * into saved from codezero_private.detroid_attempts where id=p_id and owner_id=p_actor for update;
   if not found or saved.revision is distinct from p_expected then return jsonb_build_object('applied',false,'attempt',null); end if;
   if p_attempt->>'scenarioId' is distinct from saved.scenario_id
    or (p_attempt->>'scenarioVersion')::integer is distinct from saved.scenario_version
    or (p_attempt->>'revision')::bigint is distinct from saved.revision+1 then raise exception 'IMMUTABLE_ATTEMPT'; end if;
   -- Rename or append one command, never erase or rewrite evaluated history.
   if next_commands is distinct from saved.commands then
    if jsonb_array_length(next_commands)<>jsonb_array_length(saved.commands)+1
     or (next_commands-(jsonb_array_length(next_commands)-1)) is distinct from saved.commands
     or p_attempt->>'company' is distinct from saved.company then raise exception 'HISTORY_CONFLICT'; end if;
    -- The DB must not silently accept missing/null request IDs even if the service misbehaves.
    if jsonb_typeof(next_commands->-1->'requestId') is distinct from 'string'
      or (next_commands->-1->>'requestId' ~ '^[a-zA-Z0-9_-]{1,100}
    if exists(select 1 from jsonb_array_elements(saved.commands) cmd where cmd->>'requestId'=next_commands->-1->>'requestId') then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
   end if;
   update codezero_private.detroid_attempts set company=p_attempt->>'company',commands=next_commands,revision=revision+1,updated_at=now()
   where id=p_id and owner_id=p_actor returning * into saved;
   applied=true;
  end if;
 else raise exception 'INVALID_ACTION';
 end if;
 return jsonb_build_object('applied',applied,'attempt',jsonb_build_object(
  'id',saved.id,'ownerId',saved.owner_id,'organizationId',null,'scenarioId',saved.scenario_id,
  'scenarioVersion',saved.scenario_version,'company',saved.company,'revision',saved.revision,'commands',saved.commands));
end;
$$;
revoke all on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) to service_role;

-- Private index of personal attempts. Creation order is stable across renames.
create index if not exists detroid_attempts_owner_created on codezero_private.detroid_attempts(owner_id,created_at desc,id desc);
create or replace function public.list_detroid_attempts(p_actor uuid,p_before_at timestamptz default null,p_before_id text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare entries jsonb; more boolean;
begin
 perform 1 from public.profiles where id=p_actor and status='active';
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if (p_before_at is null) <> (p_before_id is null)
  or (p_before_at is not null and not isfinite(p_before_at))
  or (p_before_id is not null and p_before_id !~ '^[a-zA-Z0-9_-]{1,100}$') then raise exception 'INVALID_ATTEMPT_CURSOR';end if;
 with page as (
  select id,scenario_id,scenario_version,company,revision,created_at,updated_at
  from codezero_private.detroid_attempts
  where owner_id=p_actor and (p_before_at is null or (created_at,id)<(p_before_at,p_before_id))
  order by created_at desc,id desc limit 11
 ), numbered as (select *,row_number() over(order by created_at desc,id desc) n from page)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'scenarioId',scenario_id,'scenarioVersion',scenario_version,'company',company,'revision',revision,
  'createdAt',to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'updatedAt',to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) order by created_at desc,id desc) filter(where n<=10),'[]'::jsonb),coalesce(bool_or(n>10),false)
 into entries,more from numbered;
 return jsonb_build_object('attempts',entries,'nextCursor',case when more then (entries->9->>'createdAt')||'~'||(entries->9->>'id') else null end);
end;
$$;
revoke all on function public.list_detroid_attempts(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.list_detroid_attempts(uuid,timestamptz,text) to service_role;
) is not true
      then raise exception 'INVALID_REQUEST_ID'; end if;
    if exists(select 1 from jsonb_array_elements(saved.commands) cmd where cmd->>'requestId'=next_commands->-1->>'requestId') then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
   end if;
   update codezero_private.detroid_attempts set company=p_attempt->>'company',commands=next_commands,revision=revision+1,updated_at=now()
   where id=p_id and owner_id=p_actor returning * into saved;
   applied=true;
  end if;
 else raise exception 'INVALID_ACTION';
 end if;
 return jsonb_build_object('applied',applied,'attempt',jsonb_build_object(
  'id',saved.id,'ownerId',saved.owner_id,'organizationId',null,'scenarioId',saved.scenario_id,
  'scenarioVersion',saved.scenario_version,'company',saved.company,'revision',saved.revision,'commands',saved.commands));
end;
$$;
revoke all on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) to service_role;

-- Private index of personal attempts. Creation order is stable across renames.
create index if not exists detroid_attempts_owner_created on codezero_private.detroid_attempts(owner_id,created_at desc,id desc);
create or replace function public.list_detroid_attempts(p_actor uuid,p_before_at timestamptz default null,p_before_id text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare entries jsonb; more boolean;
begin
 perform 1 from public.profiles where id=p_actor and status='active';
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if (p_before_at is null) <> (p_before_id is null)
  or (p_before_at is not null and not isfinite(p_before_at))
  or (p_before_id is not null and p_before_id !~ '^[a-zA-Z0-9_-]{1,100}$') then raise exception 'INVALID_ATTEMPT_CURSOR';end if;
 with page as (
  select id,scenario_id,scenario_version,company,revision,created_at,updated_at
  from codezero_private.detroid_attempts
  where owner_id=p_actor and (p_before_at is null or (created_at,id)<(p_before_at,p_before_id))
  order by created_at desc,id desc limit 11
 ), numbered as (select *,row_number() over(order by created_at desc,id desc) n from page)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'scenarioId',scenario_id,'scenarioVersion',scenario_version,'company',company,'revision',revision,
  'createdAt',to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'updatedAt',to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) order by created_at desc,id desc) filter(where n<=10),'[]'::jsonb),coalesce(bool_or(n>10),false)
 into entries,more from numbered;
 return jsonb_build_object('attempts',entries,'nextCursor',case when more then (entries->9->>'createdAt')||'~'||(entries->9->>'id') else null end);
end;
$$;
revoke all on function public.list_detroid_attempts(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.list_detroid_attempts(uuid,timestamptz,text) to service_role;
