-- EVOLUTION F4 - DRAFT, NOT A SUPABASE MIGRATION. NEVER APPLY REMOTELY.
-- First verify against a disposable Postgres, then use Supabase CLI to generate
-- a timestamped migration and review RLS/security advisors before activation.
-- Stores NO raw staff emails/rows, NO entitlement or invite data.
-- Existing dependencies: public.profiles(id,status), public.organizations(id,active),
-- public.organization_memberships(organization_id,user_id,role,active), auth.uid().
-- Atomic DDL: prevent a window where new SECURITY DEFINER functions still
-- have PostgreSQL's default PUBLIC execute grant before our REVOKE applies.
begin;
create schema if not exists codezero_private;
do $preflight$
begin
 if to_regclass('codezero_private.evolution_import_batches') is not null
 or to_regclass('codezero_private.evolution_import_audit') is not null
 or to_regprocedure('public.evolution_import_batch_prepare(uuid,uuid,text,integer,timestamptz)') is not null
 or to_regprocedure('public.evolution_import_batch_decide(uuid,uuid,uuid,text,integer,text)') is not null
 or to_regprocedure('public.evolution_import_batch_read(uuid,uuid)') is not null
 then raise exception 'EVOLUTION_IMPORT_SCHEMA_PREEXISTS_RECONCILE_FIRST' using errcode='55000'; end if;
end $preflight$;

create table codezero_private.evolution_import_batches(
 organization_id uuid not null references public.organizations(id) on delete restrict,
 batch_id uuid not null,
 requested_by uuid not null references public.profiles(id) on delete restrict,
 fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
 row_count integer not null check (row_count between 1 and 100),
 prepared_at timestamptz not null default now(),
 expires_at timestamptz not null,
 status text not null default 'prepared'
  check (status in ('prepared','approved','rejected','voided')),
 revision integer not null default 1 check (revision between 1 and 3),
 updated_at timestamptz not null default now(),
 primary key (organization_id,batch_id),
 check (expires_at>prepared_at and expires_at<=prepared_at+interval '24 hours')
);
create index evolution_import_batches_actor on codezero_private.evolution_import_batches
 (organization_id,requested_by,prepared_at desc);
alter table codezero_private.evolution_import_batches enable row level security;
revoke all on table codezero_private.evolution_import_batches from public,anon,authenticated;

create table codezero_private.evolution_import_audit(
 organization_id uuid not null,
 batch_id uuid not null,
 revision integer not null check (revision between 1 and 3),
 action_id uuid not null,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 action text not null check (action in ('prepare','approve','reject','void')),
 expected_revision integer not null check (expected_revision between 0 and 2),
 fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
 occurred_at timestamptz not null default now(),
 primary key (organization_id,batch_id,revision),
 unique (organization_id,batch_id,action_id),
 foreign key (organization_id,batch_id)
  references codezero_private.evolution_import_batches(organization_id,batch_id) on delete restrict
);
alter table codezero_private.evolution_import_audit enable row level security;
revoke all on table codezero_private.evolution_import_audit from public,anon,authenticated;
create function codezero_private.evolution_import_audit_immutable()
 returns trigger language plpgsql set search_path='' as $$
begin
 raise exception 'IMPORT_AUDIT_IMMUTABLE' using errcode='42501';
end $$;
create trigger evolution_import_audit_no_mutation
 before update or delete on codezero_private.evolution_import_audit
 for each row execute function codezero_private.evolution_import_audit_immutable();
revoke all on function codezero_private.evolution_import_audit_immutable() from public,anon,authenticated;

-- SECURITY DEFINER is required because neither browser roles nor authenticated
-- have direct table grants. These routines must be deployed by a reviewed DB
-- owner, with a fixed search_path and auth.uid() checks at EACH invocation.
-- No arbitrary p_actor parameter or pass-through next-state JSON.
create function public.evolution_import_batch_prepare(
 p_org uuid,p_batch uuid,p_fingerprint text,p_rows integer,p_expires_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid; v_row codezero_private.evolution_import_batches%rowtype;
begin
 v_actor:=auth.uid();
 if v_actor is null or p_org is null or p_batch is null
    or p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$'
    or p_rows is null or p_rows not between 1 and 100
    or p_expires_at is null or not pg_catalog.isfinite(p_expires_at)
    or p_expires_at<=pg_catalog.clock_timestamp()
    or p_expires_at>pg_catalog.clock_timestamp()+interval '24 hours'
 then raise exception 'IMPORT_INVALID_REQUEST' using errcode='22023';end if;
 -- Lock live auth rows to serialize membership revocation during preparation.
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  join public.organizations o on o.id=p_org
  where p.id=v_actor and p.status='active' and m.active and o.active
   and m.role in ('owner','admin')
  for share of p,m,o;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text||':'||p_batch::text,0));
 select * into v_row from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch for update;
 if found then
  if v_row.requested_by is distinct from v_actor
    or v_row.fingerprint is distinct from p_fingerprint
    or v_row.row_count is distinct from p_rows
   then raise exception 'IMPORT_REQUEST_CONFLICT' using errcode='23505';end if;
  -- Idempotency: the already-stored expiry remains immutable. The caller
  -- supplies a freshly bounded expiry on each retry, but it cannot extend
  -- an existing batch's lifetime; return the ORIGINAL expires_at instead.
  return pg_catalog.jsonb_build_object('status',v_row.status,'revision',v_row.revision,
   'batchId',v_row.batch_id,'fingerprint',v_row.fingerprint,'expiresAt',v_row.expires_at);
 end if;
 insert into codezero_private.evolution_import_batches(
  organization_id,batch_id,requested_by,fingerprint,row_count,expires_at
 ) values(p_org,p_batch,v_actor,p_fingerprint,p_rows,p_expires_at)
 returning * into v_row;
 insert into codezero_private.evolution_import_audit(
  organization_id,batch_id,revision,action_id,actor_id,action,expected_revision,fingerprint
 ) values(p_org,p_batch,1,p_batch,v_actor,'prepare',0,p_fingerprint);
 return pg_catalog.jsonb_build_object('status','prepared','revision',1,'batchId',p_batch,
  'fingerprint',p_fingerprint,'expiresAt',v_row.expires_at);
end $$;
revoke all on function public.evolution_import_batch_prepare(uuid,uuid,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.evolution_import_batch_prepare(uuid,uuid,text,integer,timestamptz) to authenticated;

create function public.evolution_import_batch_decide(
 p_org uuid,p_batch uuid,p_action uuid,p_kind text,p_expected integer,p_fingerprint text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid; v_row codezero_private.evolution_import_batches%rowtype;
 v_previous codezero_private.evolution_import_audit%rowtype;
begin
 v_actor:=auth.uid();
 if v_actor is null or p_org is null or p_batch is null or p_action is null
   or p_kind not in ('approve','reject','void') or p_kind is null
   or p_expected is null or p_expected not between 1 and 2
   or p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$'
 then raise exception 'IMPORT_INVALID_REQUEST' using errcode='22023'; end if;
 -- Both prepare and decide lock the live actor/membership/organization
 -- FOR SHARE before acquiring the batch FOR UPDATE row. FOR SHARE prevents
 -- a concurrent role revocation from committing before this decision commits.
 -- This common lock order eliminates the prepare/decide cycle.
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  join public.organizations o on o.id=p_org
  where p.id=v_actor and p.status='active' and m.active and o.active
   and m.role in ('owner','admin') for share of p,m,o;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 -- The row lock serializes simultaneous decisions and CAS retries.
 select * into v_row from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch for update;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 -- Recheck after lock. The FOR SHARE locks above remain held to transaction
 -- end, so an admin cannot be revoked between validation and audit.
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  join public.organizations o on o.id=p_org
  where p.id=v_actor and p.status='active' and m.active and o.active
   and m.role in ('owner','admin');
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_previous from codezero_private.evolution_import_audit
  where organization_id=p_org and batch_id=p_batch and action_id=p_action;
 if found then
  if v_previous.actor_id is distinct from v_actor
    or v_previous.action is distinct from p_kind
    or v_previous.expected_revision is distinct from p_expected
    or v_previous.fingerprint is distinct from p_fingerprint
   then raise exception 'IMPORT_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object('status',v_row.status,'revision',v_row.revision,
   'batchId',v_row.batch_id,'fingerprint',v_row.fingerprint);
 end if;
 if p_fingerprint is distinct from v_row.fingerprint
  then raise exception 'IMPORT_STALE_PREVIEW' using errcode='22023';end if;
 if p_expected is distinct from v_row.revision
  then raise exception 'IMPORT_REVISION_CONFLICT' using errcode='40001';end if;
 if p_kind in ('approve','reject') and
  (v_row.status<>'prepared' or v_row.expires_at<=pg_catalog.clock_timestamp())
  then raise exception 'IMPORT_NOT_PREPARED' using errcode='22023';end if;
 if p_kind='void' and v_row.status<>'approved'
  then raise exception 'IMPORT_NOT_APPROVED' using errcode='22023';end if;
 update codezero_private.evolution_import_batches
  set status=case p_kind when 'approve' then 'approved'
              when 'reject' then 'rejected' else 'voided' end,
      revision=revision+1,updated_at=pg_catalog.clock_timestamp()
  where organization_id=p_org and batch_id=p_batch returning * into v_row;
 insert into codezero_private.evolution_import_audit(
  organization_id,batch_id,revision,action_id,actor_id,action,expected_revision,fingerprint
 ) values(p_org,p_batch,v_row.revision,p_action,v_actor,p_kind,p_expected,p_fingerprint);
 return pg_catalog.jsonb_build_object('status',v_row.status,'revision',v_row.revision,
  'batchId',v_row.batch_id,'fingerprint',v_row.fingerprint);
end $$;
revoke all on function public.evolution_import_batch_decide(uuid,uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.evolution_import_batch_decide(uuid,uuid,uuid,text,integer,text) to authenticated;

create function public.evolution_import_batch_read(p_org uuid,p_batch uuid)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid; v_row codezero_private.evolution_import_batches%rowtype;
begin
 v_actor:=auth.uid();
 if v_actor is null or p_org is null or p_batch is null then
  raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  join public.organizations o on o.id=p_org
  where p.id=v_actor and p.status='active' and m.active and o.active
   and m.role in ('owner','admin') for share of p,m,o;
 if not found then raise exception 'IMPORT_NOT_FOUND' using errcode='42501';end if;
 select * into v_row from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch;
 if not found then return null;end if;
 return pg_catalog.jsonb_build_object('status',v_row.status,'revision',v_row.revision,
  'batchId',v_row.batch_id,'fingerprint',v_row.fingerprint,
  'rowCount',v_row.row_count,'expiresAt',v_row.expires_at);
end $$;
revoke all on function public.evolution_import_batch_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.evolution_import_batch_read(uuid,uuid) to authenticated;

-- SECURITY PROPERTIES: all RPC responses omit staff PII; no batch row contents
-- are persisted; no user creation, invitations, role grants or import writer.
-- All actions require a live active org admin and are audited in one SQL tx.
-- 'void' revokes an approved *intent*, NOT a real user import or event history.

-- All grants and function definitions become visible atomically.
commit;
