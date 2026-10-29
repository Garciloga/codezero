-- EVOLUTION F4-03 · TRANSACTIONAL STAGE ONLY; NOT A DEPLOYABLE MIGRATION.
-- Depends on existing canonical company import (20261021113000) and F4
-- import_batch_staging.sql. Do NOT apply to Supabase QA/prod.
-- SECURITY: bridge RPCs are callable ONLY by service_role, never the
-- authenticated HTTP Data API directly. A triple-flag server route supplies
-- a server-authenticated actor UUID; SQL also verifies live membership.
-- This never inserts into auth.users or organization_memberships, queues
-- invitations, sends emails, or grants a staff/admin role.
--
-- Prepared SHA256 is rechecked inside PostgreSQL against EXACT canonical
-- UTF-8 JSON payload; no client fingerprint can authorize different rows.
begin;
do $preflight$
begin
 if to_regclass('codezero_private.evolution_import_batches') is null
   or to_regclass('codezero_private.evolution_import_audit') is null
   or to_regclass('public.company_import_staging') is null
   or to_regclass('public.company_import_rows') is null
   or to_regclass('public.organization_teams') is null
   or to_regclass('codezero_private.position_programs') is null
   or to_regprocedure('public.stage_company_import(uuid,uuid,uuid,text,text,jsonb)') is null
 then raise exception 'EVOLUTION_OR_CANONICAL_IMPORT_SCHEMA_REQUIRED' using errcode='55000';end if;
 if to_regprocedure('public.evolution_import_stage(uuid,uuid,uuid,uuid,text)') is not null
   or to_regprocedure('public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid)') is not null
 then raise exception 'EVOLUTION_IMPORT_BRIDGE_PREEXISTS_RECONCILE_FIRST' using errcode='55000';end if;
end $preflight$;

-- Mapping is a private link to the canonical staging row, NOT a person
-- account or position assignment. Preserve the approved CSV external key and
-- published learning position for a future, separately approved activation.
-- A row may be linked only once; external keys are unique per organization
-- while staged/queued records remain. ON DELETE CASCADE removes links when a
-- pending canonical staging batch is safely rolled back.
create table codezero_private.evolution_import_row_links(
 organization_id uuid not null,
 batch_id uuid not null,
 canonical_row_id uuid not null references public.company_import_rows(id)
  on delete cascade,
 external_employee_id text not null
  check(pg_catalog.length(external_employee_id) between 1 and 120
   and external_employee_id ~ '^[A-Za-z0-9][A-Za-z0-9:_-]*
create unique index evolution_import_canonical_batch_id_uniq
 on codezero_private.evolution_import_batches(canonical_batch_id)
 where canonical_batch_id is not null;
alter table codezero_private.evolution_import_batches
 drop constraint evolution_import_batches_status_check;
alter table codezero_private.evolution_import_batches
 add constraint evolution_import_batches_status_check
 check(status in ('prepared','approved','rejected','voided','staged','rolled_back'));
alter table codezero_private.evolution_import_batches
 drop constraint evolution_import_batches_revision_check;
alter table codezero_private.evolution_import_batches
 add constraint evolution_import_batches_revision_check
 check(revision between 1 and 4);
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_action_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_action_check
 check(action in ('prepare','approve','reject','void','stage','rollback'));
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_revision_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_revision_check check(revision between 1 and 4);
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_expected_revision_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_expected_revision_check
 check(expected_revision between 0 and 3);

-- The approved intent's data are not stored in Evolution tables. We only
-- persist in the existing canonical company_import_* staging tables.
-- A previously approved fingerprint is the commitment to the exact bytes.
create function public.evolution_import_stage(
 p_org uuid,p_actor uuid,p_batch uuid,p_action uuid,p_payload text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=p_actor;
 v_intent codezero_private.evolution_import_batches%rowtype;
 v_payload jsonb;v_rows jsonb;v_row jsonb;v_canonical jsonb:='[]'::jsonb;
 v_team text;v_email text;v_hash text;v_count integer;v_limit integer;
 v_available integer;v_canonical_id uuid;v_replay codezero_private.evolution_import_audit%rowtype;
begin
 if v_actor is null or p_org is null or p_batch is null or p_action is null
    or p_payload is null or pg_catalog.octet_length(p_payload) not between 1 and 64000
 then raise exception 'IMPORT_INVALID_REQUEST' using errcode='22023';end if;
 -- Canonical stage_company_import locks the organization first; retain the
 -- same ordering to avoid a new lock cycle with the existing imports/seat RPCs.
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=v_actor and p.status='active' and m.active
   and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_intent from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 v_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_payload,'UTF8')),'hex');
 if v_hash is distinct from v_intent.fingerprint then
  raise exception 'IMPORT_STALE_PREVIEW' using errcode='22023';end if;
 select * into v_replay from codezero_private.evolution_import_audit
  where organization_id=p_org and batch_id=p_batch and action_id=p_action;
 if found then
  if v_replay.actor_id is distinct from v_actor or v_replay.action<>'stage'
   or v_replay.expected_revision<>2 or v_replay.fingerprint<>v_hash
   or v_intent.status<>'staged' or v_intent.canonical_batch_id is null
  then raise exception 'IMPORT_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object(
   'status','staged','revision',3,'batchId',p_batch,
   'canonicalBatchId',v_intent.canonical_batch_id,'queued',false,'invited',0);
 end if;
 if v_intent.status<>'approved' or v_intent.revision<>2
    or v_intent.expires_at<=pg_catalog.clock_timestamp()
 then raise exception 'IMPORT_NOT_APPROVED' using errcode='40001';end if;
 v_payload:=p_payload::jsonb;
 if pg_catalog.jsonb_typeof(v_payload)<>'object'
  or v_payload->>'version'<>'1' or v_payload->>'organizationId'<>p_org::text
  or pg_catalog.jsonb_typeof(v_payload->'rows')<>'array'
 then raise exception 'IMPORT_INVALID_PAYLOAD' using errcode='22023';end if;
 v_rows:=v_payload->'rows';v_count:=pg_catalog.jsonb_array_length(v_rows);
 if v_count<>v_intent.row_count or v_count not between 1 and 100
 then raise exception 'IMPORT_ROW_COUNT_CHANGED' using errcode='22023';end if;

 -- Upfront capacity snapshot; *not* an allocated/reserved seat. The existing
 -- create_company_invitation RPC must check capacity AGAIN when queued.
 select c.seat_limit into v_limit from public.organization_contracts c
  where c.organization_id=p_org and c.active and c.valid_until>pg_catalog.clock_timestamp()
  for update;
 if not found then raise exception 'IMPORT_CONTRACT_UNAVAILABLE' using errcode='42501';end if;
 v_available:=v_limit-public.company_seat_usage(p_org);
 if v_available<v_count then raise exception 'IMPORT_CAPACITY_CHANGED' using errcode='23514';end if;

 -- No user role/privilege is inferred from positionKey or externalEmployeeId.
 -- Both remain sealed into the fingerprint, but are NOT promoted to profile
 -- fields, role grants, or job_title. teamCode currently MUST equal the exact
 -- company team name (no synthetic mapping to an arbitrary team).
 for v_row in select value from pg_catalog.jsonb_array_elements(v_rows) loop
  if pg_catalog.jsonb_typeof(v_row)<>'array'
    or pg_catalog.jsonb_array_length(v_row)<>5
    or pg_catalog.jsonb_typeof(v_row->2)<>'string'
    or pg_catalog.jsonb_typeof(v_row->3)<>'string'
  then raise exception 'IMPORT_INVALID_ROW' using errcode='22023';end if;
  v_email:=v_row->>2;
  if v_email is null or pg_catalog.length(v_email)>200
    or v_email<>pg_catalog.lower(pg_catalog.btrim(v_email))
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  then raise exception 'IMPORT_INVALID_EMAIL' using errcode='22023';end if;
  select name into v_team from public.organization_teams
   where organization_id=p_org and name=v_row->>3;
  if not found then raise exception 'IMPORT_TEAM_MAPPING_REQUIRED' using errcode='22023';end if;
  v_canonical:=v_canonical || pg_catalog.jsonb_build_array(
    pg_catalog.jsonb_build_object(
     'email',v_email,'role','learner','display_name',null,
     'job_title',null,'team',v_team,'reports_to_email',null));
 end loop;
 -- Existing canonical RPC owns duplicate-account checks and the staging
 -- transaction. Its request id is the F4 action UUID for idempotency.
 v_canonical_id:=public.stage_company_import(
    p_org,v_actor,p_action,v_hash,'evolution-f4-stage',v_canonical);
 -- The canonical rows MUST be complete, never partial or silently omitted.
 if (select pg_catalog.count(*) from public.company_import_rows
    where organization_id=p_org and batch_id=v_canonical_id)<>v_count
 then raise exception 'IMPORT_INCOMPLETE_CANONICAL_STAGE' using errcode='23514';end if;
 update codezero_private.evolution_import_batches set
  canonical_batch_id=v_canonical_id,status='staged',revision=3,updated_at=pg_catalog.clock_timestamp()
 where organization_id=p_org and batch_id=p_batch;
 insert into codezero_private.evolution_import_audit
  (organization_id,batch_id,revision,action_id,actor_id,action,expected_revision,fingerprint)
 values(p_org,p_batch,3,p_action,v_actor,'stage',2,v_hash);
 return pg_catalog.jsonb_build_object(
  'status','staged','revision',3,'batchId',p_batch,
  'canonicalBatchId',v_canonical_id,'queued',false,'invited',0);
end $$;
revoke all on function public.evolution_import_stage(uuid,uuid,uuid,uuid,text)
 from public,anon,authenticated;
grant execute on function public.evolution_import_stage(uuid,uuid,uuid,uuid,text)
 to service_role;

-- Compensating rollback is ONLY for pending rows without invitations.
-- It cannot reverse an Auth account or any queued/sent invitation. A
-- distinct future offboarding flow must handle those irreversible events.
create function public.evolution_import_rollback_stage(
 p_org uuid,p_actor uuid,p_batch uuid,p_action uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=p_actor;
 v_intent codezero_private.evolution_import_batches%rowtype;
 v_rows integer;v_bad integer;v_replay codezero_private.evolution_import_audit%rowtype;
begin
 if v_actor is null or p_org is null or p_batch is null or p_action is null
 then raise exception 'IMPORT_INVALID_REQUEST' using errcode='22023';end if;
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=v_actor and p.status='active' and m.active
   and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_intent from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_replay from codezero_private.evolution_import_audit
  where organization_id=p_org and batch_id=p_batch and action_id=p_action;
 if found then
  if v_replay.actor_id is distinct from v_actor or v_replay.action<>'rollback'
    or v_intent.status<>'rolled_back'
  then raise exception 'IMPORT_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object('status','rolled_back',
   'revision',4,'batchId',p_batch,'invited',0);
 end if;
 if v_intent.status<>'staged' or v_intent.revision<>3 or
   v_intent.canonical_batch_id is null then
  raise exception 'IMPORT_NOT_ROLLBACKABLE' using errcode='40001';end if;
 -- FOR UPDATE serializes with canonical queue_company_import.
 perform 1 from public.company_import_staging
  where id=v_intent.canonical_batch_id and organization_id=p_org for update;
 if not found then raise exception 'IMPORT_CANONICAL_MISSING' using errcode='42501';end if;
 select pg_catalog.count(*),
   pg_catalog.count(*) filter(where state<>'pending' or invitation_id is not null)
 into v_rows,v_bad
 from public.company_import_rows
 where organization_id=p_org and batch_id=v_intent.canonical_batch_id;
 if v_rows<>v_intent.row_count or v_bad<>0
 then raise exception 'IMPORT_ALREADY_QUEUED_OR_CHANGED' using errcode='42501';end if;
 delete from public.company_import_rows
  where organization_id=p_org and batch_id=v_intent.canonical_batch_id;
 delete from public.company_import_staging
  where organization_id=p_org and id=v_intent.canonical_batch_id;
 update codezero_private.evolution_import_batches
  set status='rolled_back',revision=4,updated_at=pg_catalog.clock_timestamp()
  where organization_id=p_org and batch_id=p_batch;
 insert into codezero_private.evolution_import_audit
  (organization_id,batch_id,revision,action_id,actor_id,action,expected_revision,fingerprint)
 values(p_org,p_batch,4,p_action,v_actor,'rollback',3,v_intent.fingerprint);
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,v_actor,'evolution_import_stage_rolled_back',
  pg_catalog.jsonb_build_object('batchId',p_batch,'canonicalBatchId',v_intent.canonical_batch_id));
 return pg_catalog.jsonb_build_object('status','rolled_back',
   'revision',4,'batchId',p_batch,'invited',0);
end $$;
revoke all on function public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid)
 to service_role;

-- These functions are not invoked by public routes yet.
-- Activation requires a separate disabled-by-default feature gate AND
-- QA RLS, PostgreSQL concurrency and canonical contract checks.
commit;
),
 position_key text not null references codezero_private.position_programs(position_key)
  on delete restrict,
 team_id uuid not null,
 created_at timestamptz not null default pg_catalog.now(),
 primary key(organization_id,batch_id,canonical_row_id),
 unique(canonical_row_id),
 unique(organization_id,external_employee_id),
 foreign key(organization_id,batch_id)
  references codezero_private.evolution_import_batches(organization_id,batch_id)
  on delete restrict,
 foreign key(organization_id,team_id)
  references public.organization_teams(organization_id,id) on delete restrict
);
create index evolution_import_links_position on
 codezero_private.evolution_import_row_links(organization_id,position_key,team_id);
alter table codezero_private.evolution_import_row_links enable row level security;
revoke all on codezero_private.evolution_import_row_links
 from public,anon,authenticated;
-- Only service-role/privileged definer code may link imported employees; no
-- direct browser grants, no copy of CSV email or employee personal details.

alter table codezero_private.evolution_import_batches
 add column canonical_batch_id uuid;
create unique index evolution_import_canonical_batch_id_uniq
 on codezero_private.evolution_import_batches(canonical_batch_id)
 where canonical_batch_id is not null;
alter table codezero_private.evolution_import_batches
 drop constraint evolution_import_batches_status_check;
alter table codezero_private.evolution_import_batches
 add constraint evolution_import_batches_status_check
 check(status in ('prepared','approved','rejected','voided','staged','rolled_back'));
alter table codezero_private.evolution_import_batches
 drop constraint evolution_import_batches_revision_check;
alter table codezero_private.evolution_import_batches
 add constraint evolution_import_batches_revision_check
 check(revision between 1 and 4);
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_action_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_action_check
 check(action in ('prepare','approve','reject','void','stage','rollback'));
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_revision_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_revision_check check(revision between 1 and 4);
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_expected_revision_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_expected_revision_check
 check(expected_revision between 0 and 3);

-- The approved intent's data are not stored in Evolution tables. We only
-- persist in the existing canonical company_import_* staging tables.
-- A previously approved fingerprint is the commitment to the exact bytes.
create function public.evolution_import_stage(
 p_org uuid,p_actor uuid,p_batch uuid,p_action uuid,p_payload text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=p_actor;
 v_intent codezero_private.evolution_import_batches%rowtype;
 v_payload jsonb;v_rows jsonb;v_row jsonb;v_canonical jsonb:='[]'::jsonb;
 v_team text;v_email text;v_hash text;v_count integer;v_limit integer;
 v_available integer;v_canonical_id uuid;v_replay codezero_private.evolution_import_audit%rowtype;
begin
 if v_actor is null or p_org is null or p_batch is null or p_action is null
    or p_payload is null or pg_catalog.octet_length(p_payload) not between 1 and 64000
 then raise exception 'IMPORT_INVALID_REQUEST' using errcode='22023';end if;
 -- Canonical stage_company_import locks the organization first; retain the
 -- same ordering to avoid a new lock cycle with the existing imports/seat RPCs.
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=v_actor and p.status='active' and m.active
   and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_intent from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 v_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_payload,'UTF8')),'hex');
 if v_hash is distinct from v_intent.fingerprint then
  raise exception 'IMPORT_STALE_PREVIEW' using errcode='22023';end if;
 select * into v_replay from codezero_private.evolution_import_audit
  where organization_id=p_org and batch_id=p_batch and action_id=p_action;
 if found then
  if v_replay.actor_id is distinct from v_actor or v_replay.action<>'stage'
   or v_replay.expected_revision<>2 or v_replay.fingerprint<>v_hash
   or v_intent.status<>'staged' or v_intent.canonical_batch_id is null
  then raise exception 'IMPORT_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object(
   'status','staged','revision',3,'batchId',p_batch,
   'canonicalBatchId',v_intent.canonical_batch_id,'queued',false,'invited',0);
 end if;
 if v_intent.status<>'approved' or v_intent.revision<>2
    or v_intent.expires_at<=pg_catalog.clock_timestamp()
 then raise exception 'IMPORT_NOT_APPROVED' using errcode='40001';end if;
 v_payload:=p_payload::jsonb;
 if pg_catalog.jsonb_typeof(v_payload)<>'object'
  or v_payload->>'version'<>'1' or v_payload->>'organizationId'<>p_org::text
  or pg_catalog.jsonb_typeof(v_payload->'rows')<>'array'
 then raise exception 'IMPORT_INVALID_PAYLOAD' using errcode='22023';end if;
 v_rows:=v_payload->'rows';v_count:=pg_catalog.jsonb_array_length(v_rows);
 if v_count<>v_intent.row_count or v_count not between 1 and 100
 then raise exception 'IMPORT_ROW_COUNT_CHANGED' using errcode='22023';end if;

 -- Upfront capacity snapshot; *not* an allocated/reserved seat. The existing
 -- create_company_invitation RPC must check capacity AGAIN when queued.
 select c.seat_limit into v_limit from public.organization_contracts c
  where c.organization_id=p_org and c.active and c.valid_until>pg_catalog.clock_timestamp()
  for update;
 if not found then raise exception 'IMPORT_CONTRACT_UNAVAILABLE' using errcode='42501';end if;
 v_available:=v_limit-public.company_seat_usage(p_org);
 if v_available<v_count then raise exception 'IMPORT_CAPACITY_CHANGED' using errcode='23514';end if;

 -- No user role/privilege is inferred from positionKey or externalEmployeeId.
 -- Both remain sealed into the fingerprint, but are NOT promoted to profile
 -- fields, role grants, or job_title. teamCode currently MUST equal the exact
 -- company team name (no synthetic mapping to an arbitrary team).
 for v_row in select value from pg_catalog.jsonb_array_elements(v_rows) loop
  if pg_catalog.jsonb_typeof(v_row)<>'array'
    or pg_catalog.jsonb_array_length(v_row)<>5
    or pg_catalog.jsonb_typeof(v_row->2)<>'string'
    or pg_catalog.jsonb_typeof(v_row->3)<>'string'
  then raise exception 'IMPORT_INVALID_ROW' using errcode='22023';end if;
  v_email:=v_row->>2;
  if v_email is null or pg_catalog.length(v_email)>200
    or v_email<>pg_catalog.lower(pg_catalog.btrim(v_email))
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  then raise exception 'IMPORT_INVALID_EMAIL' using errcode='22023';end if;
  select name into v_team from public.organization_teams
   where organization_id=p_org and name=v_row->>3;
  if not found then raise exception 'IMPORT_TEAM_MAPPING_REQUIRED' using errcode='22023';end if;
  v_canonical:=v_canonical || pg_catalog.jsonb_build_array(
    pg_catalog.jsonb_build_object(
     'email',v_email,'role','learner','display_name',null,
     'job_title',null,'team',v_team,'reports_to_email',null));
 end loop;
 -- Existing canonical RPC owns duplicate-account checks and the staging
 -- transaction. Its request id is the F4 action UUID for idempotency.
 v_canonical_id:=public.stage_company_import(
    p_org,v_actor,p_action,v_hash,'evolution-f4-stage',v_canonical);
 -- The canonical rows MUST be complete, never partial or silently omitted.
 if (select pg_catalog.count(*) from public.company_import_rows
    where organization_id=p_org and batch_id=v_canonical_id)<>v_count
 then raise exception 'IMPORT_INCOMPLETE_CANONICAL_STAGE' using errcode='23514';end if;
 update codezero_private.evolution_import_batches set
  canonical_batch_id=v_canonical_id,status='staged',revision=3,updated_at=pg_catalog.clock_timestamp()
 where organization_id=p_org and batch_id=p_batch;
 insert into codezero_private.evolution_import_audit
  (organization_id,batch_id,revision,action_id,actor_id,action,expected_revision,fingerprint)
 values(p_org,p_batch,3,p_action,v_actor,'stage',2,v_hash);
 return pg_catalog.jsonb_build_object(
  'status','staged','revision',3,'batchId',p_batch,
  'canonicalBatchId',v_canonical_id,'queued',false,'invited',0);
end $$;
revoke all on function public.evolution_import_stage(uuid,uuid,uuid,uuid,text)
 from public,anon,authenticated;
grant execute on function public.evolution_import_stage(uuid,uuid,uuid,uuid,text)
 to service_role;

-- Compensating rollback is ONLY for pending rows without invitations.
-- It cannot reverse an Auth account or any queued/sent invitation. A
-- distinct future offboarding flow must handle those irreversible events.
create function public.evolution_import_rollback_stage(
 p_org uuid,p_actor uuid,p_batch uuid,p_action uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=p_actor;
 v_intent codezero_private.evolution_import_batches%rowtype;
 v_rows integer;v_bad integer;v_replay codezero_private.evolution_import_audit%rowtype;
begin
 if v_actor is null or p_org is null or p_batch is null or p_action is null
 then raise exception 'IMPORT_INVALID_REQUEST' using errcode='22023';end if;
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=v_actor and p.status='active' and m.active
   and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_intent from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_replay from codezero_private.evolution_import_audit
  where organization_id=p_org and batch_id=p_batch and action_id=p_action;
 if found then
  if v_replay.actor_id is distinct from v_actor or v_replay.action<>'rollback'
    or v_intent.status<>'rolled_back'
  then raise exception 'IMPORT_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object('status','rolled_back',
   'revision',4,'batchId',p_batch,'invited',0);
 end if;
 if v_intent.status<>'staged' or v_intent.revision<>3 or
   v_intent.canonical_batch_id is null then
  raise exception 'IMPORT_NOT_ROLLBACKABLE' using errcode='40001';end if;
 -- FOR UPDATE serializes with canonical queue_company_import.
 perform 1 from public.company_import_staging
  where id=v_intent.canonical_batch_id and organization_id=p_org for update;
 if not found then raise exception 'IMPORT_CANONICAL_MISSING' using errcode='42501';end if;
 select pg_catalog.count(*),
   pg_catalog.count(*) filter(where state<>'pending' or invitation_id is not null)
 into v_rows,v_bad
 from public.company_import_rows
 where organization_id=p_org and batch_id=v_intent.canonical_batch_id;
 if v_rows<>v_intent.row_count or v_bad<>0
 then raise exception 'IMPORT_ALREADY_QUEUED_OR_CHANGED' using errcode='42501';end if;
 delete from public.company_import_rows
  where organization_id=p_org and batch_id=v_intent.canonical_batch_id;
 delete from public.company_import_staging
  where organization_id=p_org and id=v_intent.canonical_batch_id;
 update codezero_private.evolution_import_batches
  set status='rolled_back',revision=4,updated_at=pg_catalog.clock_timestamp()
  where organization_id=p_org and batch_id=p_batch;
 insert into codezero_private.evolution_import_audit
  (organization_id,batch_id,revision,action_id,actor_id,action,expected_revision,fingerprint)
 values(p_org,p_batch,4,p_action,v_actor,'rollback',3,v_intent.fingerprint);
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,v_actor,'evolution_import_stage_rolled_back',
  pg_catalog.jsonb_build_object('batchId',p_batch,'canonicalBatchId',v_intent.canonical_batch_id));
 return pg_catalog.jsonb_build_object('status','rolled_back',
   'revision',4,'batchId',p_batch,'invited',0);
end $$;
revoke all on function public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid)
 to service_role;

-- These functions are not invoked by public routes yet.
-- Activation requires a separate disabled-by-default feature gate AND
-- QA RLS, PostgreSQL concurrency and canonical contract checks.
commit;
