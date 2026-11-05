-- Nonmonetary Time Off → payroll review packages.
-- Deliberately NOT an export to tt_payroll_exports, not a payroll approval,
-- and not a payment, timecard or wage calculation.
create table public.leave_payroll_packets(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 period_id uuid not null,
 prepared_by_actor_id uuid not null,
 idempotency_key uuid not null,
 manifest jsonb not null check(jsonb_typeof(manifest)='object'),
 manifest_sha256 text not null check(manifest_sha256~'^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 unique(tenant_id,id),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,period_id) references public.tt_payroll_periods(organization_id,id),
 foreign key(tenant_id,prepared_by_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_payroll_packets_period_idx on public.leave_payroll_packets(tenant_id,period_id,created_at desc);
create index leave_payroll_packets_actor_idx on public.leave_payroll_packets(tenant_id,prepared_by_actor_id);
alter table public.leave_payroll_packets enable row level security;
revoke all on public.leave_payroll_packets from public,anon,authenticated,service_role;
grant select on public.leave_payroll_packets to service_role;
create trigger leave_payroll_packets_immutable before update or delete on public.leave_payroll_packets
 for each row execute function codezero_private.leave_immutable();
create trigger leave_payroll_packets_no_truncate before truncate on public.leave_payroll_packets
 for each statement execute function codezero_private.leave_immutable();

-- Composite uniqueness ensures foreign keys cannot reference another tenant's draft.
alter table public.leave_payroll_handoff_drafts
 add constraint leave_payroll_handoff_drafts_tenant_id_id_uq unique(tenant_id,id);

create table public.leave_payroll_packet_items(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 packet_id uuid not null,
 draft_id uuid not null,
 created_at timestamptz not null default now(),
 unique(tenant_id,packet_id,draft_id),
 foreign key(tenant_id,packet_id) references public.leave_payroll_packets(tenant_id,id),
 foreign key(tenant_id,draft_id) references public.leave_payroll_handoff_drafts(tenant_id,id)
);
create index leave_payroll_packet_items_draft_idx on public.leave_payroll_packet_items(tenant_id,draft_id);
alter table public.leave_payroll_packet_items enable row level security;
revoke all on public.leave_payroll_packet_items from public,anon,authenticated,service_role;
grant select on public.leave_payroll_packet_items to service_role;
create trigger leave_payroll_packet_items_immutable before update or delete on public.leave_payroll_packet_items
 for each row execute function codezero_private.leave_immutable();
create trigger leave_payroll_packet_items_no_truncate before truncate on public.leave_payroll_packet_items
 for each statement execute function codezero_private.leave_immutable();

create table public.leave_payroll_packet_reviews(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 packet_id uuid not null,
 reviewed_by_actor_id uuid not null,
 decision text not null check(decision in ('ACKNOWLEDGE_FOR_PAYROLL_REVIEW','RETURN_FOR_REWORK')),
 reason text not null check(char_length(btrim(reason)) between 10 and 2000),
 idempotency_key uuid not null,
 created_at timestamptz not null default now(),
 unique(tenant_id,packet_id),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,packet_id) references public.leave_payroll_packets(tenant_id,id),
 foreign key(tenant_id,reviewed_by_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_payroll_packet_reviews_actor_idx on public.leave_payroll_packet_reviews(tenant_id,reviewed_by_actor_id);
alter table public.leave_payroll_packet_reviews enable row level security;
revoke all on public.leave_payroll_packet_reviews from public,anon,authenticated,service_role;
grant select on public.leave_payroll_packet_reviews to service_role;
create trigger leave_payroll_packet_reviews_immutable before update or delete on public.leave_payroll_packet_reviews
 for each row execute function codezero_private.leave_immutable();
create trigger leave_payroll_packet_reviews_no_truncate before truncate on public.leave_payroll_packet_reviews
 for each statement execute function codezero_private.leave_immutable();

-- Fail closed for stale evidence, wrong branch, closed/approved pay periods.
create function codezero_private.leave_draft_payroll_readiness(
 p_tenant uuid,p_draft uuid,p_period uuid
) returns text language plpgsql stable set search_path='' as $$
declare d public.leave_payroll_handoff_drafts%rowtype;
  rec public.leave_shift_reconciliation_runs%rowtype;
  payroll public.tt_payroll_periods%rowtype;
  employee public.tt_employees%rowtype;
  shift_row public.tt_shifts_scheduled%rowtype;
  latest_id uuid; shift_date date;
begin
 select * into d from public.leave_payroll_handoff_drafts
 where tenant_id=p_tenant and id=p_draft;
 if not found then return 'DRAFT_NOT_FOUND';end if;
 select * into rec from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and id=d.reconciliation_id;
 select * into payroll from public.tt_payroll_periods
 where organization_id=p_tenant and id=p_period;
 select * into employee from public.tt_employees
 where organization_id=p_tenant and id=d.employee_id;
 select * into shift_row from public.tt_shifts_scheduled
 where organization_id=p_tenant and id=d.shift_id;
 if rec.id is null or payroll.id is null or employee.id is null or shift_row.id is null
 then return 'SCOPE_NOT_FOUND';end if;
 if payroll.status not in ('OPEN','IN_REVIEW') then return 'PAYROLL_PERIOD_LOCKED';end if;
 if payroll.branch_id is not null and payroll.branch_id is distinct from employee.branch_id
 then return 'PAYROLL_BRANCH_MISMATCH';end if;
 shift_date:=(shift_row.start_utc at time zone coalesce(employee.timezone,'UTC'))::date;
 if shift_date not between payroll.starts_on and payroll.ends_on
 then return 'PAYROLL_DATE_MISMATCH';end if;
 select id into latest_id from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and shift_id=d.shift_id
 order by capture_sequence desc limit 1;
 if latest_id is distinct from rec.id then return 'SUPERSEDED';end if;
 if codezero_private.leave_current_reconciliation_source(p_tenant,d.shift_id)
    is distinct from rec.evidence->'source' then return 'STALE_SOURCE';end if;
 if codezero_private.leave_shift_payroll_closed(p_tenant,d.shift_id,d.employee_id)
 then return 'PAYROLL_PERIOD_LOCKED';end if;
 return 'READY_FOR_MANUAL_MAPPING';
end $$;
revoke all on function codezero_private.leave_draft_payroll_readiness(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;

-- Serializes all packet operations per payroll period, so 2 concurrent requests
-- cannot package the same draft twice.
create function public.leave_build_payroll_packet(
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
    where i.tenant_id=p_tenant and i.draft_id=draft
      and (rev.id is null or rev.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW')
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
revoke all on function public.leave_build_payroll_packet(uuid,uuid,uuid,uuid[],uuid)
 from public,anon,authenticated;
grant execute on function public.leave_build_payroll_packet(uuid,uuid,uuid,uuid[],uuid)
 to service_role;

-- Two-person check: documentary acknowledgement, NOT payroll authorization.
create function public.leave_review_payroll_packet(
 p_tenant uuid,p_packet uuid,p_actor uuid,p_decision text,p_reason text,p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 packet public.leave_payroll_packets%rowtype; period_row public.tt_payroll_periods%rowtype;
 role_name text; active_member boolean; previous public.leave_payroll_packet_reviews%rowtype;
 item record; eligibility text; reviewer_id uuid; review_id uuid;
begin
 if p_tenant is null or p_packet is null or p_actor is null or p_idempotency is null
  or p_decision not in ('ACKNOWLEDGE_FOR_PAYROLL_REVIEW','RETURN_FOR_REWORK')
  or char_length(btrim(coalesce(p_reason,''))) not between 10 and 2000
 then raise exception 'LEAVE_PACKET_REVIEW_INVALID' using errcode='23514';end if;
 select role,active into role_name,active_member from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(active_member,false) or role_name not in ('admin','owner')
 then raise exception 'LEAVE_PACKET_REVIEW_ADMIN_REQUIRED' using errcode='42501';end if;
 select * into packet from public.leave_payroll_packets
 where tenant_id=p_tenant and id=p_packet;
 if not found then raise exception 'LEAVE_PACKET_NOT_FOUND' using errcode='23514';end if;
 select * into period_row from public.tt_payroll_periods
 where organization_id=p_tenant and id=packet.period_id for update;
 if not found then raise exception 'LEAVE_PACKET_PERIOD_NOT_FOUND' using errcode='23514';end if;
 if packet.prepared_by_actor_id=p_actor
 then raise exception 'LEAVE_PACKET_SELF_REVIEW_FORBIDDEN' using errcode='42501';end if;
 select * into previous from public.leave_payroll_packet_reviews
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
   if previous.packet_id<>p_packet or previous.reviewed_by_actor_id<>p_actor
    or previous.decision<>p_decision or previous.reason<>p_reason
   then raise exception 'LEAVE_PACKET_REVIEW_IDEMPOTENCY_REUSED' using errcode='23514';end if;
   return jsonb_build_object('packetId',p_packet,'reviewId',previous.id,
     'decision',previous.decision,'replayed',true,'payrollAuthorized',false);
 end if;
 if exists(select 1 from public.leave_payroll_packet_reviews
 where tenant_id=p_tenant and packet_id=p_packet)
 then raise exception 'LEAVE_PACKET_ALREADY_REVIEWED' using errcode='23514';end if;
 if p_decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW' then
  if period_row.status not in ('OPEN','IN_REVIEW')
   then raise exception 'LEAVE_PACKET_PERIOD_CLOSED' using errcode='23514';end if;
  if packet.manifest_sha256<>encode(sha256(convert_to(packet.manifest::text,'UTF8')),'hex')
   then raise exception 'LEAVE_PACKET_MANIFEST_CHANGED' using errcode='23514';end if;
  for item in select i.draft_id from public.leave_payroll_packet_items i
   where i.tenant_id=p_tenant and i.packet_id=p_packet order by i.draft_id loop
   eligibility:=codezero_private.leave_draft_payroll_readiness(p_tenant,item.draft_id,packet.period_id);
   if eligibility<>'READY_FOR_MANUAL_MAPPING' then
    raise exception 'LEAVE_PACKET_STALE_DRAFT:%',eligibility using errcode='23514';end if;
  end loop;
 end if;
 insert into public.leave_payroll_packet_reviews(
  tenant_id,packet_id,reviewed_by_actor_id,decision,reason,idempotency_key)
 values(p_tenant,p_packet,p_actor,p_decision,p_reason,p_idempotency)
 returning id into review_id;
 return jsonb_build_object('packetId',p_packet,'reviewId',review_id,
  'decision',p_decision,'replayed',false,'payrollAuthorized',false);
end $$;
revoke all on function public.leave_review_payroll_packet(uuid,uuid,uuid,text,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_review_payroll_packet(uuid,uuid,uuid,text,text,uuid)
 to service_role;

-- Read-only; status of each acknowledged packet is recalculated on every query.
create function public.leave_list_payroll_packets(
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
  'id',p.id,'periodId',p.period_id,'createdAt',p.created_at,
  'preparedByActorId',p.prepared_by_actor_id,'manifestSha256',p.manifest_sha256,
  'itemCount',jsonb_array_length(p.manifest->'items'),
  'documentReview',coalesce(rev.decision,'PENDING_INDEPENDENT_REVIEW'),
  'reviewedByActorId',rev.reviewed_by_actor_id,
  'handoffState',case when rev.decision='RETURN_FOR_REWORK' then 'RETURNED'
    when exists(select 1 from public.leave_payroll_packet_items item
      where item.tenant_id=p.tenant_id and item.packet_id=p.id
       and codezero_private.leave_draft_payroll_readiness(p.tenant_id,item.draft_id,p.period_id)
         <>'READY_FOR_MANUAL_MAPPING') then 'STALE'
    when rev.decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW' then 'ACKNOWLEDGED_EVIDENCE'
    else 'PENDING_INDEPENDENT_REVIEW' end,
  'payrollAuthorized',false,'paid',false
 ) order by p.created_at desc,p.id desc),'[]'::jsonb) into rows
 from (select * from public.leave_payroll_packets
       where tenant_id=p_tenant order by created_at desc,id desc limit p_limit) p
 left join public.leave_payroll_packet_reviews rev
   on rev.tenant_id=p.tenant_id and rev.packet_id=p.id;
 return rows;
end $$;
revoke all on function public.leave_list_payroll_packets(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.leave_list_payroll_packets(uuid,uuid,integer)
 to service_role;
