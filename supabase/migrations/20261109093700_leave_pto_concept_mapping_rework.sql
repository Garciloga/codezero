-- Allow re-issuance after concept-mapping rejection, but never after recognition.
-- Once a concept mapping is reviewed, its original packet cannot be amended.
create or replace function public.leave_map_payroll_concept(
 t uuid,p uuid,d uuid,c uuid,a uuid,key_id uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare pack public.leave_payroll_packets%rowtype;cat public.leave_payroll_concepts%rowtype;
 previous public.leave_payroll_concept_assignments%rowtype; rid uuid; src text[];status text;
begin
 if t is null or p is null or d is null or c is null or a is null or key_id is null
 then raise exception 'LEAVE_MAP_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m
 where m.organization_id=t and m.user_id=a and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_MAP_FORBIDDEN' using errcode='42501';end if;
 select * into pack from public.leave_payroll_packets where tenant_id=t and id=p;
 if not found then raise exception 'LEAVE_MAP_PACKET_NOT_FOUND' using errcode='23514';end if;
 perform 1 from public.tt_payroll_periods where organization_id=t and id=pack.period_id for update;
 select * into previous from public.leave_payroll_concept_assignments
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if row(previous.packet_id,previous.draft_id,previous.concept_id,previous.actor_id)
    is distinct from row(p,d,c,a)
  then raise exception 'LEAVE_MAP_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return previous.id;
 end if;
 if exists(select 1 from public.leave_payroll_concept_reviews
    where tenant_id=t and packet_id=p)
 then raise exception 'LEAVE_MAP_ALREADY_REVIEWED' using errcode='23514';end if;
 if not exists(select 1 from public.leave_payroll_packet_reviews r
   where r.tenant_id=t and r.packet_id=p and r.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW')
 then raise exception 'LEAVE_MAP_DOC_REVIEW_REQUIRED' using errcode='23514';end if;
 if not exists(select 1 from public.leave_payroll_packet_items i
   where i.tenant_id=t and i.packet_id=p and i.draft_id=d)
 then raise exception 'LEAVE_MAP_DRAFT_NOT_IN_PACKET' using errcode='23514';end if;
 status:=codezero_private.leave_draft_payroll_readiness(t,d,pack.period_id);
 if status<>'READY_FOR_MANUAL_MAPPING'
 then raise exception 'LEAVE_MAP_STALE:%',status using errcode='23514';end if;
 select * into cat from public.leave_payroll_concepts where tenant_id=t and id=c;
 if not found then raise exception 'LEAVE_MAP_CONCEPT_NOT_FOUND' using errcode='23514';end if;
 src:=codezero_private.leave_draft_payroll_class(t,d);
 if src is null or src is distinct from array[cat.category::text,cat.jurisdiction]
 then raise exception 'LEAVE_MAP_CATEGORY_MISMATCH' using errcode='23514';end if;
 if exists(select 1 from public.leave_payroll_concept_assignments where
  tenant_id=t and packet_id=p and draft_id=d)
 then raise exception 'LEAVE_MAP_ALREADY_ASSIGNED' using errcode='23514';end if;
 insert into public.leave_payroll_concept_assignments(
  tenant_id,packet_id,draft_id,concept_id,actor_id,idempotency_key)
 values(t,p,d,c,a,key_id) returning id into rid;
 return rid;
end $$;

create or replace function public.leave_build_payroll_packet(
 p_tenant uuid,p_period uuid,p_actor uuid,p_draft_ids uuid[],p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 period_row public.tt_payroll_periods%rowtype;
 role_name text; active_member boolean; existing public.leave_payroll_packets%rowtype;
 ids uuid[]; drafts jsonb; manifest_json jsonb; manifest_hash text; packet_id uuid;
 draft uuid; eligibility text; conflicts integer; row_count integer;
begin
 if p_tenant is null or p_period is null or p_actor is null or p_idempotency is null
 or p_draft_ids is null or cardinality(p_draft_ids)<1 or cardinality(p_draft_ids)>50
 then raise exception 'LEAVE_PACKET_INVALID_ARGUMENTS' using errcode='23514';end if;
 select array_agg(distinct v order by v) into ids from unnest(p_draft_ids) v;
 if cardinality(ids)<>cardinality(p_draft_ids) or array_position(ids,null) is not null
 then raise exception 'LEAVE_PACKET_DUPLICATE_OR_NULL_ITEMS' using errcode='23514';end if;
 select role,active into role_name,active_member
 from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(active_member,false) or role_name not in ('admin','owner')
 then raise exception 'LEAVE_PACKET_ADMIN_REQUIRED' using errcode='42501';end if;
 select * into period_row from public.tt_payroll_periods
 where organization_id=p_tenant and id=p_period for update;
 if not found then raise exception 'LEAVE_PACKET_PERIOD_NOT_FOUND' using errcode='23514';end if;
 select * into existing from public.leave_payroll_packets
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
  if existing.period_id<>p_period or existing.prepared_by_actor_id<>p_actor
     or existing.manifest->'draftIds' is distinct from to_jsonb(ids)
  then raise exception 'LEAVE_PACKET_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('packetId',existing.id,'manifestSha256',existing.manifest_sha256,
    'reviewState','PENDING_INDEPENDENT_REVIEW','replayed',true);
 end if;
 if period_row.status not in ('OPEN','IN_REVIEW')
 then raise exception 'LEAVE_PACKET_PERIOD_CLOSED' using errcode='23514';end if;
 foreach draft in array ids loop
  eligibility:=codezero_private.leave_draft_payroll_readiness(p_tenant,draft,p_period);
  if eligibility<>'READY_FOR_MANUAL_MAPPING'
   then raise exception 'LEAVE_PACKET_DRAFT_INELIGIBLE:%',eligibility using errcode='23514';end if;
  if exists(
    select 1 from public.leave_payroll_packet_items i
    join public.leave_payroll_packets p on p.id=i.packet_id and p.tenant_id=i.tenant_id
    left join public.leave_payroll_packet_reviews rev on rev.packet_id=p.id and rev.tenant_id=p.tenant_id
    left join public.leave_payroll_concept_reviews concept_review
      on concept_review.packet_id=p.id and concept_review.tenant_id=p.tenant_id
    where i.tenant_id=p_tenant and i.draft_id=draft
      and (rev.id is null or (rev.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW'
       and (concept_review.id is null or concept_review.decision='ACKNOWLEDGE_CONCEPT_MAPPING')))
  ) then raise exception 'LEAVE_PACKET_DRAFT_ALREADY_PACKAGED' using errcode='23514';end if;
 end loop;
 select count(*),coalesce(jsonb_agg(jsonb_build_object(
   'draftId',d.id,'employeeId',d.employee_id,'shiftId',d.shift_id,
   'reconciliationId',d.reconciliation_id,'sourceHash',d.evidence_hash,
   'scheduledMinutes',d.scheduled_minutes,'presenceMinutes',d.presence_minutes,
   'approvedLeaveMinutes',d.approved_leave_minutes
 ) order by d.id),'[]'::jsonb)
 into row_count,drafts from public.leave_payroll_handoff_drafts d
 where d.tenant_id=p_tenant and d.id=any(ids);
 if row_count<>cardinality(ids) then raise exception 'LEAVE_PACKET_DRAFT_COUNT_MISMATCH' using errcode='23514';end if;
 manifest_json:=jsonb_build_object('schemaVersion','leave-timeoff-handoff-v1',
 'tenantId',p_tenant,'periodId',p_period,
 'draftIds',to_jsonb(ids),'items',drafts,
 'disclaimer','Nonmonetary attendance evidence only; not payable hours or a payment authorization.');
 manifest_hash:=encode(sha256(convert_to(manifest_json::text,'UTF8')),'hex');
 insert into public.leave_payroll_packets(
 tenant_id,period_id,prepared_by_actor_id,idempotency_key,manifest,manifest_sha256)
 values(p_tenant,p_period,p_actor,p_idempotency,manifest_json,manifest_hash)
 returning id into packet_id;
 insert into public.leave_payroll_packet_items(tenant_id,packet_id,draft_id)
 select p_tenant,packet_id,v from unnest(ids) v;
 return jsonb_build_object('packetId',packet_id,'manifestSha256',manifest_hash,
   'itemCount',row_count,'reviewState','PENDING_INDEPENDENT_REVIEW','replayed',false);
end $$;

-- Preserve database order in JSON aggregate, including same-transaction packages.
create or replace function public.leave_list_payroll_packets(
 p_tenant uuid,p_actor uuid,p_limit integer default 50
) returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text; active_member boolean; rows jsonb;
begin
 if p_tenant is null or p_actor is null or p_limit is null or p_limit<1 or p_limit>100
 then raise exception 'LEAVE_PACKET_LIST_INVALID' using errcode='23514';end if;
 select role,active into role_name,active_member from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(active_member,false) or role_name not in ('admin','owner')
 then raise exception 'LEAVE_PACKET_LIST_ADMIN_REQUIRED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',p.id,'packetSequence',p.packet_sequence,'periodId',p.period_id,'createdAt',p.created_at,
  'preparedByActorId',p.prepared_by_actor_id,'manifestSha256',p.manifest_sha256,
  'itemCount',jsonb_array_length(p.manifest->'items'),
  'documentReview',coalesce(rev.decision,'PENDING_INDEPENDENT_REVIEW'),
  'reviewedByActorId',rev.reviewed_by_actor_id,
  'conceptReview',coalesce(cmr.decision,'PENDING_CLASSIFICATION'),
  'handoffState',case when cmr.decision='RETURN_CONCEPT_MAPPING' then 'MAPPING_RETURNED'
    when rev.decision='RETURN_FOR_REWORK' then 'RETURNED'
    when exists(select 1 from public.leave_payroll_packet_items item
      where item.tenant_id=p.tenant_id and item.packet_id=p.id
       and codezero_private.leave_draft_payroll_readiness(p.tenant_id,item.draft_id,p.period_id)
         <>'READY_FOR_MANUAL_MAPPING') then 'STALE'
    when cmr.decision='ACKNOWLEDGE_CONCEPT_MAPPING' then 'CLASSIFIED_AND_REVIEWED'
    when rev.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW' then 'ACKNOWLEDGED_EVIDENCE'
    else 'PENDING_INDEPENDENT_REVIEW' end,
  'payrollAuthorized',false,'paid',false
 ) order by p.packet_sequence desc),'[]'::jsonb) into rows
 from (select * from public.leave_payroll_packets
       where tenant_id=p_tenant order by packet_sequence desc limit p_limit) p
 left join public.leave_payroll_packet_reviews rev
   on rev.tenant_id=p.tenant_id and rev.packet_id=p.id
 left join public.leave_payroll_concept_reviews cmr
  on cmr.tenant_id=p.tenant_id and cmr.packet_id=p.id;
 return rows;
end $$;


