-- Prisma Evolution F1 · persistent causal campaign runs.
-- Versioned SQL. Review in isolated QA before deployment; DO NOT apply to production.
-- Only commands are authoritative; state_digest is a derived integrity check that
-- the trusted application recomputes by deterministic replay.
do $prisma_reconcile$
begin
 if to_regclass('codezero_private.prisma_campaign_runs') is not null
    or to_regprocedure('public.prisma_campaign_run_store(uuid,uuid,text,text,bigint,jsonb)') is not null
    or to_regprocedure('public.prisma_campaign_oversight(uuid,uuid,text,uuid,text)') is not null
 then raise exception 'PRISMA_CAMPAIGN_SCHEMA_PREEXISTS_RECONCILE_FIRST' using errcode='55000';
 end if;
end
$prisma_reconcile$;

create schema if not exists codezero_private;
create table codezero_private.prisma_campaign_runs (
 organization_id uuid not null references public.organizations(id),
 id text not null check(id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 owner_id uuid not null references public.profiles(id),
 campaign_id text not null check(campaign_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 campaign_version integer not null check(campaign_version > 0),
 revision bigint not null default 0 check(revision between 0 and 9007199254740991),
 commands jsonb not null default '[]' check(jsonb_typeof(commands)='array' and jsonb_array_length(commands)<=5000 and octet_length(commands::text)<=1000000),
 state_digest text not null check(state_digest ~ '^[0-9a-f]{64}$'),
 -- Derived progress summary (replayed by the trusted app). The only part peers may see.
 progress jsonb not null default '{}' check(jsonb_typeof(progress)='object' and octet_length(progress::text)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (organization_id, id)
);
create index prisma_campaign_runs_owner on codezero_private.prisma_campaign_runs(organization_id, owner_id, updated_at desc);
alter table codezero_private.prisma_campaign_runs enable row level security;
revoke all on codezero_private.prisma_campaign_runs from public, anon, authenticated;
grant usage on schema codezero_private to service_role;
grant select, insert, update on codezero_private.prisma_campaign_runs to service_role;
-- No client policies and no DELETE grant: history is append-only.

create or replace function public.prisma_campaign_run_store(p_actor uuid, p_org uuid, p_action text, p_id text, p_expected bigint default null, p_run jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved codezero_private.prisma_campaign_runs%rowtype; next_commands jsonb;
begin
 -- Live membership locked until commit: removal from the org cannot race a write.
 perform 1 from public.profiles p join public.organization_memberships m on m.user_id=p.id and m.active
  where p.id=p_actor and p.status='active' and m.organization_id=p_org for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_id is null or p_id !~ '^[a-zA-Z0-9_-]{1,100}$' then raise exception 'INVALID_ID'; end if;
 if p_action='read' then
  select * into saved from codezero_private.prisma_campaign_runs where organization_id=p_org and id=p_id and owner_id=p_actor;
  if not found then return jsonb_build_object('applied',false,'run',null); end if;
  return jsonb_build_object('applied',false,'run',to_jsonb(saved));
 end if;
 if p_action not in ('insert','compare_and_swap') then raise exception 'INVALID_ACTION'; end if;
 if p_run is null or p_run->>'id' is distinct from p_id or p_run->>'ownerId' is distinct from p_actor::text
  or p_run->>'organizationId' is distinct from p_org::text or jsonb_typeof(p_run->'commands') is distinct from 'array'
 then raise exception 'INVALID_RUN'; end if;
 next_commands=p_run->'commands';
 if p_action='insert' then
  if p_run->>'revision'<>'0' or next_commands<>'[]'::jsonb then raise exception 'INVALID_INITIAL_RUN'; end if;
  insert into codezero_private.prisma_campaign_runs(organization_id,id,owner_id,campaign_id,campaign_version,state_digest,progress)
  values(p_org,p_id,p_actor,p_run->>'campaignId',(p_run->>'campaignVersion')::integer,p_run->>'stateDigest',coalesce(p_run->'progress','{}'))
  on conflict do nothing returning * into saved;
  return jsonb_build_object('applied',found,'run',case when found then to_jsonb(saved) else null end);
 end if;
 select * into saved from codezero_private.prisma_campaign_runs where organization_id=p_org and id=p_id and owner_id=p_actor for update;
 if not found or saved.revision is distinct from p_expected then return jsonb_build_object('applied',false,'run',null); end if;
 if p_run->>'campaignId' is distinct from saved.campaign_id or (p_run->>'campaignVersion')::integer is distinct from saved.campaign_version
  or (p_run->>'revision')::bigint is distinct from saved.revision+1 then raise exception 'IMMUTABLE_RUN'; end if;
 -- Append exactly one command or none (digest repair); never rewrite history.
 if next_commands is distinct from saved.commands and (jsonb_array_length(next_commands)<>jsonb_array_length(saved.commands)+1
   or (next_commands-(jsonb_array_length(next_commands)-1)) is distinct from saved.commands
   or (next_commands->-1->>'requestId' ~ '^[a-zA-Z0-9_-]{1,100}$') is not true) then raise exception 'HISTORY_CONFLICT'; end if;
 update codezero_private.prisma_campaign_runs set revision=saved.revision+1, commands=next_commands,
  state_digest=p_run->>'stateDigest', progress=coalesce(p_run->'progress','{}'), updated_at=now() where organization_id=p_org and id=p_id returning * into saved;
 return jsonb_build_object('applied',true,'run',to_jsonb(saved));
end $$;
revoke all on function public.prisma_campaign_run_store(uuid,uuid,text,text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.prisma_campaign_run_store(uuid,uuid,text,text,bigint,jsonb) to service_role;

-- Oversight. Roles from organization_memberships:
--  owner/admin           -> read any run in the organization (read-only).
--  manager/supervisor    -> read runs of people in their reporting chain (reports_to, transitive).
--  every active member   -> 'progress': progress summaries of the organization; never commands/digest.
create or replace function public.prisma_campaign_oversight(p_actor uuid, p_org uuid, p_action text, p_owner uuid default null, p_id text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor_role text; saved codezero_private.prisma_campaign_runs%rowtype; allowed boolean;
begin
 select m.role into actor_role from public.profiles p join public.organization_memberships m on m.user_id=p.id and m.active
  where p.id=p_actor and p.status='active' and m.organization_id=p_org for share of m;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_action='progress' then
  return coalesce((select jsonb_agg(jsonb_build_object('ownerId',r.owner_id,'displayName',m.display_name,'runId',r.id,
     'campaignId',r.campaign_id,'campaignVersion',r.campaign_version,'progress',r.progress,'updatedAt',r.updated_at) order by r.updated_at desc)
   from codezero_private.prisma_campaign_runs r join public.organization_memberships m on m.organization_id=r.organization_id and m.user_id=r.owner_id and m.active
   where r.organization_id=p_org),'[]'::jsonb);
 elsif p_action='read' then
  if p_owner is null or p_id is null or p_id !~ '^[a-zA-Z0-9_-]{1,100}$' then raise exception 'INVALID_ID'; end if;
  if actor_role in ('owner','admin') then allowed=true;
  elsif actor_role in ('manager','supervisor') then
   with recursive chain(user_id) as (
     select user_id from public.organization_memberships where organization_id=p_org and reports_to=p_actor and active
     union select m.user_id from public.organization_memberships m join chain c on m.reports_to=c.user_id where m.organization_id=p_org and m.active)
   select exists(select 1 from chain where user_id=p_owner) into allowed;
  else allowed=false; end if;
  if not allowed then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  select * into saved from codezero_private.prisma_campaign_runs where organization_id=p_org and owner_id=p_owner and id=p_id;
  return case when found then to_jsonb(saved) else null end;
 end if;
 raise exception 'INVALID_ACTION';
end $$;
revoke all on function public.prisma_campaign_oversight(uuid,uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.prisma_campaign_oversight(uuid,uuid,text,uuid,text) to service_role;
