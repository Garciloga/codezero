-- GARCILOGA EVOLUTION · F4 READ-ONLY ACTIVATION READINESS (DRAFT)
-- NOT a deployed migration. Applies ONLY after import_handoff_review_staging.sql.
-- No invitation, membership, Auth user, job title, position assignment, seat
-- reservation or queue. This computes a FUTURE workflow preview, not execution.
begin;
do $preflight$
begin
 if to_regclass('codezero_private.evolution_import_handoffs') is null
  or to_regclass('codezero_private.evolution_import_row_links') is null
  or to_regclass('public.organization_contracts') is null
  or to_regprocedure('codezero_private.evolution_handoff_snapshot(uuid,uuid)') is null
  or to_regprocedure('public.company_seat_usage(uuid)') is null
 then raise exception 'EVOLUTION_HANDOFF_OR_SEATS_REQUIRED' using errcode='55000';end if;
 if to_regprocedure('public.evolution_import_activation_preview(uuid,uuid,uuid)') is not null
 then raise exception 'EVOLUTION_ACTIVATION_PREVIEW_EXISTS' using errcode='55000';end if;
end $preflight$;

create function public.evolution_import_activation_preview(
 p_org uuid,p_actor uuid,p_batch uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_review codezero_private.evolution_import_handoffs%rowtype;
 v_snapshot jsonb;
 v_valid boolean:=false;
 v_approved boolean:=false;
 v_contract_limit integer;
 v_used integer;
 v_remaining integer:=0;
 v_contract_valid boolean:=false;
 v_capacity_ok boolean:=false;
 v_count integer:=0;
 v_groups jsonb:='[]'::jsonb;
 v_blockers jsonb:='[]'::jsonb;
begin
 if p_org is null or p_actor is null or p_batch is null then
  raise exception 'ACTIVATION_PREVIEW_NOT_FOUND' using errcode='42501';end if;
 -- Same org lock ordering as F4 staging and handoff; never bypass fresh
 -- company/actor checks even though the RPC runs under service_role.
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ACTIVATION_PREVIEW_NOT_FOUND' using errcode='42501';end if;
 perform 1 from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org
  where p.id=p_actor and p.status='active' and m.active
   and m.role in ('owner','admin') for share of p,m;
 if not found then raise exception 'ACTIVATION_PREVIEW_NOT_FOUND' using errcode='42501';end if;
 select * into v_review from codezero_private.evolution_import_handoffs
  where organization_id=p_org and batch_id=p_batch;
 if not found then raise exception 'ACTIVATION_PREVIEW_NOT_FOUND' using errcode='42501';end if;
 v_count:=v_review.row_count;
 v_approved:=v_review.status='approved_for_future_activation'
  and v_review.revision=2;
 -- Snapshot locks original stage and canonical staging; returned digest binds
 -- team UUIDs, canonical row IDs, employee external keys and position keys.
 begin
  v_snapshot:=codezero_private.evolution_handoff_snapshot(p_org,p_batch);
  v_valid:=pg_catalog.coalesce(
   v_review.canonical_batch_id=(v_snapshot->>'canonicalBatchId')::uuid
   and v_review.mapping_digest=v_snapshot->>'mappingDigest'
   and v_review.row_count=(v_snapshot->>'rowCount')::integer,false);
 exception when sqlstate '40001' then v_valid:=false;
 end;
 if not v_approved then
  v_blockers:=v_blockers || pg_catalog.jsonb_build_array('HANDOFF_NOT_APPROVED');
 end if;
 if not v_valid then
  v_blockers:=v_blockers || pg_catalog.jsonb_build_array('STAGING_CHANGED');
 end if;

 -- Quotas are NOT reserved by this read. A future transaction must check
 -- contracts, active memberships and outstanding invitations again before
 -- queueing, creating accounts or assigning positions.
 select c.seat_limit into v_contract_limit
 from public.organization_contracts c
 where c.organization_id=p_org and c.active
   and c.valid_until>pg_catalog.clock_timestamp()
 for update;
 v_contract_valid:=found;
 if v_contract_valid then
  v_used:=public.company_seat_usage(p_org);
  v_remaining:=pg_catalog.greatest(v_contract_limit-v_used,0);
  v_capacity_ok:=pg_catalog.coalesce(v_remaining>=v_count,false);
 end if;
 if not v_contract_valid then
  v_blockers:=v_blockers || pg_catalog.jsonb_build_array('CONTRACT_UNAVAILABLE');
 elsif not v_capacity_ok then
  v_blockers:=v_blockers || pg_catalog.jsonb_build_array('CAPACITY_CHANGED');
 end if;

 -- Group statistics are not person-level assignments. Suppress small
 -- position groups; never disclose employee identifiers or CSV emails.
 if v_valid then
  select pg_catalog.coalesce(pg_catalog.jsonb_agg(
   pg_catalog.jsonb_build_object(
     'positionKey',x.position_key,'count',x.total
   ) order by x.position_key
  ),'[]'::jsonb) into v_groups
  from (
   select l.position_key,pg_catalog.count(*)::integer as total
   from codezero_private.evolution_import_row_links l
   where l.organization_id=p_org and l.batch_id=p_batch
   group by l.position_key
   having pg_catalog.count(*)>=5
  ) x;
 end if;
 -- These are not optional. A reviewed plan is NEVER an instruction to
 -- start an invitation worker or link an employee's learning membership.
 v_blockers:=v_blockers || pg_catalog.jsonb_build_array(
  'ACCOUNT_ACCEPTANCE_REQUIRED','POSITION_ASSIGNMENT_PENDING',
  'ACTIVATION_WORKER_DISABLED');
 return pg_catalog.jsonb_build_object(
  'batchId',p_batch,
  'reviewApproved',v_approved,'reviewValid',v_valid,
  'capacitySufficient',v_capacity_ok,'contractValid',v_contract_valid,
  'rowCount',v_count,'availableSeatsSnapshot',v_remaining,
  'readyForFutureWorkflow',v_approved and v_valid and v_capacity_ok,
  'activationEnabled',false,'invitationsSent',0,'accountsCreated',0,
  'positionsAssigned',0,'seatsReserved',0,
  'groupThreshold',5,'positionGroups',v_groups,'blockers',v_blockers);
end $$;
revoke all on function public.evolution_import_activation_preview(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.evolution_import_activation_preview(uuid,uuid,uuid)
 to service_role;
commit;
