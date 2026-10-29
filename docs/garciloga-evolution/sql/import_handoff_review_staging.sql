-- GARCILOGA EVOLUTION · F4 HANDOFF REVIEW DRAFT
-- NOT an applied migration. Depends on F4 import_stage_bridge_staging.sql.
-- No queue, invitation, Auth user, membership, seat grant or learning assignment.
-- Separate review from import approve/stage. All writes are PRIVATE and
-- transactionally auditable; never expose service_role RPCs to browser JWTs.
begin;
do $preflight$
begin
 if to_regclass('codezero_private.evolution_import_batches') is null
    or to_regclass('codezero_private.evolution_import_row_links') is null
    or to_regclass('public.company_import_rows') is null
    or to_regprocedure('public.evolution_import_stage(uuid,uuid,uuid,uuid,text)') is null
 then raise exception 'EVOLUTION_STAGE_REQUIRED' using errcode='55000';end if;
 if to_regclass('codezero_private.evolution_import_handoffs') is not null
   or to_regprocedure('public.evolution_import_handoff_prepare(uuid,uuid,uuid,uuid)') is not null
 then raise exception 'EVOLUTION_HANDOFF_ALREADY_EXISTS' using errcode='55000';end if;
end $preflight$;

create table codezero_private.evolution_import_handoffs(
 organization_id uuid not null,
 batch_id uuid not null,
 canonical_batch_id uuid not null,
 prepared_by uuid not null references public.profiles(id),
 mapping_digest text not null check(mapping_digest ~ '^[a-f0-9]{64}$'),
 row_count integer not null check(row_count between 1 and 100),
 status text not null check(status in
  ('pending_review','approved_for_future_activation','rejected','voided')),
 revision integer not null check(revision between 1 and 3),
 prepared_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(organization_id,batch_id),
 foreign key(organization_id,batch_id)
  references codezero_private.evolution_import_batches(organization_id,batch_id)
   on delete restrict
);
alter table codezero_private.evolution_import_handoffs enable row level security;
revoke all on codezero_private.evolution_import_handoffs from public,anon,authenticated;

create table codezero_private.evolution_import_handoff_audit(
 organization_id uuid not null,
 batch_id uuid not null,
 revision integer not null check(revision between 1 and 3),
 action_id uuid not null,
 action text not null check(action in ('prepare','approve','reject','void')),
 actor_id uuid not null references public.profiles(id),
 expected_revision integer not null check(expected_revision between 0 and 2),
 occurred_at timestamptz not null default now(),
 primary key(organization_id,batch_id,revision),
 unique(organization_id,batch_id,action_id),
 foreign key(organization_id,batch_id)
  references codezero_private.evolution_import_handoffs(organization_id,batch_id)
   on delete restrict
);
alter table codezero_private.evolution_import_handoff_audit enable row level security;
revoke all on codezero_private.evolution_import_handoff_audit from public,anon,authenticated;
create trigger evolution_handoff_audit_no_mutation
 before update or delete on codezero_private.evolution_import_handoff_audit
 for each row execute function codezero_private.evolution_import_audit_immutable();

-- Shared check is also called during every handoff transition.
-- Caller already locks the organization. Locking the original batch and
-- canonical staging serializes against stage rollback and queue operations.
create function codezero_private.evolution_handoff_snapshot(
 p_org uuid,p_batch uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_batch codezero_private.evolution_import_batches%rowtype;
 v_count integer;v_bad integer;v_links integer;v_digest text;
begin
 select * into v_batch from codezero_private.evolution_import_batches
  where organization_id=p_org and batch_id=p_batch and status='staged'
  for update;
 if not found or v_batch.canonical_batch_id is null then
  raise exception 'HANDOFF_NOT_STAGED' using errcode='40001';end if;
 perform 1 from public.company_import_staging
  where organization_id=p_org and id=v_batch.canonical_batch_id for update;
 if not found then raise exception 'HANDOFF_STAGE_MISSING' using errcode='40001';end if;
 select pg_catalog.count(*),
  pg_catalog.count(*) filter(where state<>'pending' or invitation_id is not null)
 into v_count,v_bad from public.company_import_rows
 where organization_id=p_org and batch_id=v_batch.canonical_batch_id;
 select pg_catalog.count(*) into v_links
 from codezero_private.evolution_import_row_links l
 join public.company_import_rows r on r.id=l.canonical_row_id
 where l.organization_id=p_org and l.batch_id=p_batch
   and r.organization_id=p_org and r.batch_id=v_batch.canonical_batch_id
   and r.team_id=l.team_id and r.role='learner';
 if v_count<>v_batch.row_count or v_links<>v_count or v_bad<>0
 then raise exception 'HANDOFF_ROWS_CHANGED' using errcode='40001';end if;
 select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
  pg_catalog.coalesce(pg_catalog.jsonb_agg(
   pg_catalog.jsonb_build_array(
    l.canonical_row_id,l.external_employee_id,l.position_key,l.team_id
   ) order by l.canonical_row_id)::text,'[]'),'UTF8')),'hex')
 into v_digest
 from codezero_private.evolution_import_row_links l
 where l.organization_id=p_org and l.batch_id=p_batch;
 return pg_catalog.jsonb_build_object(
  'rowCount',v_count,'mappingDigest',v_digest,
  'canonicalBatchId',v_batch.canonical_batch_id);
end $$;
revoke all on function codezero_private.evolution_handoff_snapshot(uuid,uuid)
 from public,anon,authenticated;
grant execute on function codezero_private.evolution_handoff_snapshot(uuid,uuid)
 to service_role;

-- AUTH is enforced inside EVERY service-role RPC against an actor extracted
-- from a genuine server-side session. Never accept an actor from the browser.
create function public.evolution_import_handoff_prepare(
 p_org uuid,p_actor uuid,p_batch uuid,p_action uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_snapshot jsonb;v_review codezero_private.evolution_import_handoffs%rowtype;
 v_event codezero_private.evolution_import_handoff_audit%rowtype;
begin
 if p_org is null or p_actor is null or p_batch is null or p_action is null
 then raise exception 'HANDOFF_INVALID' using errcode='22023';end if;
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=p_actor and p.status='active' and m.active
    and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 v_snapshot:=codezero_private.evolution_handoff_snapshot(p_org,p_batch);
 select * into v_review from codezero_private.evolution_import_handoffs
  where organization_id=p_org and batch_id=p_batch for update;
 if found then
  select * into v_event from codezero_private.evolution_import_handoff_audit
   where organization_id=p_org and batch_id=p_batch and action_id=p_action;
  if not found or v_event.action<>'prepare' or v_event.actor_id<>p_actor
    or v_review.prepared_by<>p_actor
    or v_review.canonical_batch_id<>((v_snapshot->>'canonicalBatchId')::uuid)
    or v_review.mapping_digest<>v_snapshot->>'mappingDigest'
  then raise exception 'HANDOFF_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object('batchId',p_batch,'status',v_review.status,
   'revision',v_review.revision,'rowCount',v_review.row_count,
   'activationEnabled',false,'invited',0,'assigned',0);
 end if;
 insert into codezero_private.evolution_import_handoffs
 (organization_id,batch_id,canonical_batch_id,prepared_by,mapping_digest,row_count,status,revision)
 values(p_org,p_batch,(v_snapshot->>'canonicalBatchId')::uuid,p_actor,
   v_snapshot->>'mappingDigest',(v_snapshot->>'rowCount')::integer,'pending_review',1);
 insert into codezero_private.evolution_import_handoff_audit
 (organization_id,batch_id,revision,action_id,action,actor_id,expected_revision)
 values(p_org,p_batch,1,p_action,'prepare',p_actor,0);
 return pg_catalog.jsonb_build_object('batchId',p_batch,'status','pending_review',
  'revision',1,'rowCount',(v_snapshot->>'rowCount')::integer,
  'activationEnabled',false,'invited',0,'assigned',0);
end $$;

create function public.evolution_import_handoff_decide(
 p_org uuid,p_actor uuid,p_batch uuid,p_action uuid,
 p_decision text,p_expected_revision integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_review codezero_private.evolution_import_handoffs%rowtype;
 v_event codezero_private.evolution_import_handoff_audit%rowtype;
 v_snapshot jsonb;v_status text;v_revision integer;
begin
 if p_org is null or p_actor is null or p_batch is null or p_action is null
    or p_decision not in ('approve','reject','void')
    or p_expected_revision is null or p_expected_revision not in (1,2)
 then raise exception 'HANDOFF_INVALID' using errcode='22023';end if;
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=p_actor and p.status='active' and m.active
    and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 -- Match stage/rollback lock ordering: org -> original batch ->
 -- canonical staging -> handoff. Do not lock the handoff row first,
 -- or concurrent rollback/decision can introduce a lock cycle.
 v_snapshot:=codezero_private.evolution_handoff_snapshot(p_org,p_batch);
 select * into v_review from codezero_private.evolution_import_handoffs
  where organization_id=p_org and batch_id=p_batch for update;
 if not found then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 select * into v_event from codezero_private.evolution_import_handoff_audit
  where organization_id=p_org and batch_id=p_batch and action_id=p_action;
 if found then
  if v_event.actor_id<>p_actor or v_event.action<>p_decision
     or v_event.expected_revision<>p_expected_revision
     or v_review.revision<v_event.revision
  then raise exception 'HANDOFF_REQUEST_CONFLICT' using errcode='23505';end if;
  return pg_catalog.jsonb_build_object('batchId',p_batch,'status',v_review.status,
   'revision',v_review.revision,'rowCount',v_review.row_count,
   'activationEnabled',false,'invited',0,'assigned',0);
 end if;
 if v_review.revision<>p_expected_revision then
  raise exception 'HANDOFF_STALE_REVISION' using errcode='40001';end if;
 if (p_decision in ('approve','reject') and
     (v_review.status<>'pending_review' or p_expected_revision<>1))
   or (p_decision='void' and
     (v_review.status<>'approved_for_future_activation' or p_expected_revision<>2))
 then raise exception 'HANDOFF_INVALID_TRANSITION' using errcode='40001';end if;
 -- A decision is NEVER valid for a rolled-back, queued or changed staging.
 -- Snapshot was locked and verified before the handoff row.
 if v_review.canonical_batch_id<>((v_snapshot->>'canonicalBatchId')::uuid)
   or v_review.mapping_digest<>v_snapshot->>'mappingDigest'
   or v_review.row_count<>(v_snapshot->>'rowCount')::integer
 then raise exception 'HANDOFF_MAPPING_STALE' using errcode='40001';end if;
 v_status:=case p_decision when 'approve' then 'approved_for_future_activation'
   when 'reject' then 'rejected' else 'voided' end;
 v_revision:=p_expected_revision+1;
 update codezero_private.evolution_import_handoffs
  set status=v_status,revision=v_revision,updated_at=pg_catalog.clock_timestamp()
  where organization_id=p_org and batch_id=p_batch;
 insert into codezero_private.evolution_import_handoff_audit
 (organization_id,batch_id,revision,action_id,action,actor_id,expected_revision)
 values(p_org,p_batch,v_revision,p_action,p_decision,p_actor,p_expected_revision);
 return pg_catalog.jsonb_build_object('batchId',p_batch,'status',v_status,
  'revision',v_revision,'rowCount',v_review.row_count,
  'activationEnabled',false,'invited',0,'assigned',0);
end $$;

create function public.evolution_import_handoff_read(
 p_org uuid,p_actor uuid,p_batch uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_review codezero_private.evolution_import_handoffs%rowtype;
 v_actor_ok boolean;v_valid boolean:=false;v_snapshot jsonb;
begin
 if p_org is null or p_actor is null or p_batch is null
 then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 select exists(
  select 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  join public.organizations o on o.id=p_org
  where p.id=p_actor and p.status='active' and m.active and o.active
    and m.role in ('owner','admin')
 ) into v_actor_ok;
 if not v_actor_ok then raise exception 'HANDOFF_NOT_FOUND' using errcode='42501';end if;
 select * into v_review from codezero_private.evolution_import_handoffs
  where organization_id=p_org and batch_id=p_batch;
 if not found then return pg_catalog.jsonb_build_object('batchId',p_batch,
   'status','not_prepared','revision',0,'rowCount',0,'reviewValid',false,
   'activationEnabled',false,'invited',0,'assigned',0);end if;
 -- A previous approval becomes informational only if canonical staging was
 -- rolled back/queued or the linked row set changed. NO future writer may use
 -- only the status field; it must revalidate all these conditions at commit.
 begin
  v_snapshot:=codezero_private.evolution_handoff_snapshot(p_org,p_batch);
  v_valid:=v_review.canonical_batch_id=(v_snapshot->>'canonicalBatchId')::uuid
   and v_review.mapping_digest=v_snapshot->>'mappingDigest'
   and v_review.row_count=(v_snapshot->>'rowCount')::integer;
 exception when sqlstate '40001' then v_valid:=false;
 end;
 return pg_catalog.jsonb_build_object('batchId',p_batch,'status',v_review.status,
  'revision',v_review.revision,'rowCount',v_review.row_count,
  'reviewValid',v_valid,'activationEnabled',false,'invited',0,'assigned',0);
end $$;

revoke all on function public.evolution_import_handoff_prepare(uuid,uuid,uuid,uuid)
 from public,anon,authenticated;
revoke all on function public.evolution_import_handoff_decide(uuid,uuid,uuid,uuid,text,integer)
 from public,anon,authenticated;
revoke all on function public.evolution_import_handoff_read(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.evolution_import_handoff_prepare(uuid,uuid,uuid,uuid)
 to service_role;
grant execute on function public.evolution_import_handoff_decide(uuid,uuid,uuid,uuid,text,integer)
 to service_role;
grant execute on function public.evolution_import_handoff_read(uuid,uuid,uuid)
 to service_role;
commit;
