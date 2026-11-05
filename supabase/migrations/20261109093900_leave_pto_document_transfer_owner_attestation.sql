-- Owner attests to nonmonetary legal mapping readiness only.
-- This never exports, pays, computes wages or authorizes deduction.
create table public.leave_payroll_transfer_attestations (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 packet_id uuid not null,
 attested_by_actor_id uuid not null,
 idempotency_key uuid not null,
 reason text not null check(length(btrim(reason)) between 12 and 2000),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 snapshot_sha256 text not null check(snapshot_sha256 ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 unique(tenant_id,id),unique(tenant_id,packet_id),unique(tenant_id,idempotency_key),
 foreign key(tenant_id,packet_id) references public.leave_payroll_packets(tenant_id,id),
 foreign key(tenant_id,attested_by_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_transfer_attestation_actor_idx
 on public.leave_payroll_transfer_attestations(tenant_id,attested_by_actor_id);
alter table public.leave_payroll_transfer_attestations enable row level security;
revoke all on public.leave_payroll_transfer_attestations from public,anon,authenticated,service_role;
grant select on public.leave_payroll_transfer_attestations to service_role;
create trigger leave_transfer_attestation_immutable
 before update or delete on public.leave_payroll_transfer_attestations
 for each row execute function codezero_private.leave_immutable();
create trigger leave_transfer_attestation_no_truncate
 before truncate on public.leave_payroll_transfer_attestations
 for each statement execute function codezero_private.leave_immutable();

-- Verifies all source rows and the original reviewed packet are still eligible.
-- A prepared mapping cannot be reclassified as payroll wages.
create function codezero_private.leave_transfer_source_snapshot(t uuid,p uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare pack public.leave_payroll_packets%rowtype;
 status text;expected_count integer;actual_count integer;row_item record;rows jsonb;signature jsonb;
begin
 select * into pack from public.leave_payroll_packets where tenant_id=t and id=p;
 if not found then raise exception 'LEAVE_TRANSFER_PACKET_NOT_FOUND' using errcode='23514';end if;
 if pack.manifest_sha256<>encode(sha256(convert_to(pack.manifest::text,'UTF8')),'hex')
 then raise exception 'LEAVE_TRANSFER_PACKET_TAMPERED' using errcode='23514';end if;
 if not exists(select 1 from public.leave_payroll_packet_reviews
    where tenant_id=t and packet_id=p and decision='ACKNOWLEDGE_FOR_PAYROLL_REVIEW')
 or not exists(select 1 from public.leave_payroll_concept_reviews
    where tenant_id=t and packet_id=p and decision='ACKNOWLEDGE_CONCEPT_MAPPING')
 then raise exception 'LEAVE_TRANSFER_DOCUMENTS_NOT_APPROVED' using errcode='23514';end if;
 select count(*) into expected_count from public.leave_payroll_packet_items
 where tenant_id=t and packet_id=p;
 select count(*) into actual_count from public.leave_payroll_concept_assignments
 where tenant_id=t and packet_id=p;
 if expected_count<1 or actual_count<>expected_count
 then raise exception 'LEAVE_TRANSFER_INCOMPLETE_MAPPING' using errcode='23514';end if;
 for row_item in
  select x.draft_id,c.category,c.jurisdiction
  from public.leave_payroll_concept_assignments x
  join public.leave_payroll_concepts c on c.tenant_id=x.tenant_id and c.id=x.concept_id
  where x.tenant_id=t and x.packet_id=p
 loop
  status:=codezero_private.leave_draft_payroll_readiness(t,row_item.draft_id,pack.period_id);
  if status<>'READY_FOR_MANUAL_MAPPING'
  then raise exception 'LEAVE_TRANSFER_STALE_EVIDENCE:%',status using errcode='23514';end if;
  if codezero_private.leave_draft_payroll_class(t,row_item.draft_id)
   is distinct from array[row_item.category::text,row_item.jurisdiction]
  then raise exception 'LEAVE_TRANSFER_SOURCE_CLASS_CHANGED' using errcode='23514';end if;
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object(
    'draftId',x.draft_id,'employeeId',d.employee_id,'employeeNumber',e.employee_number,
    'shiftId',d.shift_id,'sourceHash',d.evidence_hash,
    'leaveCategory',c.category,'jurisdiction',c.jurisdiction,
    'classificationCode',c.code,
    'presenceEvidenceMinutes',d.presence_minutes,
    'approvedLeaveEvidenceMinutes',d.approved_leave_minutes
  ) order by x.draft_id),'[]'::jsonb)
 into rows
 from public.leave_payroll_concept_assignments x
 join public.leave_payroll_handoff_drafts d on d.tenant_id=x.tenant_id and d.id=x.draft_id
 join public.tt_employees e on e.organization_id=d.tenant_id and e.id=d.employee_id
 join public.leave_payroll_concepts c on c.tenant_id=x.tenant_id and c.id=x.concept_id
 where x.tenant_id=t and x.packet_id=p;
 return jsonb_build_object(
  'schemaVersion','leave-payroll-document-transfer-v1',
  'tenantId',t,'periodId',pack.period_id,
  'packetId',p,'packetSha256',pack.manifest_sha256,
  'items',rows,
  'disclaimer','Nonmonetary classified evidence. No salary, paid hours, tax or monetary approval.'
 );
end $$;
revoke all on function codezero_private.leave_transfer_source_snapshot(uuid,uuid)
 from public,anon,authenticated,service_role;

create function public.leave_attest_payroll_document_transfer(
 t uuid,p uuid,a uuid,reason text,key_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare pack public.leave_payroll_packets%rowtype;
 older public.leave_payroll_transfer_attestations%rowtype;
 item record;source jsonb;digest text;attest_id uuid;
begin
 if t is null or p is null or a is null or key_id is null or
  reason is null or length(btrim(reason)) not between 12 and 2000
 then raise exception 'LEAVE_TRANSFER_INVALID_INPUT' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships
  where organization_id=t and user_id=a and active and role='owner')
 then raise exception 'LEAVE_TRANSFER_OWNER_REQUIRED' using errcode='42501';end if;
 select * into pack from public.leave_payroll_packets where tenant_id=t and id=p;
 if not found then raise exception 'LEAVE_TRANSFER_PACKET_NOT_FOUND' using errcode='23514';end if;
 perform 1 from public.tt_payroll_periods
 where organization_id=t and id=pack.period_id for update;
 if pack.prepared_by_actor_id=a or exists(
  select 1 from public.leave_payroll_concept_assignments
  where tenant_id=t and packet_id=p and actor_id=a
 ) then raise exception 'LEAVE_TRANSFER_INDEPENDENT_OWNER_REQUIRED' using errcode='42501';end if;
 select * into older from public.leave_payroll_transfer_attestations
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if older.packet_id<>p or older.attested_by_actor_id<>a
   or older.reason<>btrim(reason)
  then raise exception 'LEAVE_TRANSFER_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('attestationId',older.id,
   'sha256',older.snapshot_sha256,'replayed',true,
   'payrollAuthorized',false,'exportAuthorized',false,'transferExecuted',false);
 end if;
 if exists(select 1 from public.leave_payroll_transfer_attestations where tenant_id=t and packet_id=p)
 then raise exception 'LEAVE_TRANSFER_ALREADY_ATTESTED' using errcode='23514';end if;
 source:=codezero_private.leave_transfer_source_snapshot(t,p);
 digest:=encode(sha256(convert_to(source::text,'UTF8')),'hex');
 insert into public.leave_payroll_transfer_attestations(
 tenant_id,packet_id,attested_by_actor_id,idempotency_key,reason,snapshot,snapshot_sha256)
 values(t,p,a,key_id,btrim(reason),source,digest) returning id into attest_id;
 return jsonb_build_object('attestationId',attest_id,'sha256',digest,
  'replayed',false,'payrollAuthorized',false,'exportAuthorized',false,'transferExecuted',false);
end $$;
revoke all on function public.leave_attest_payroll_document_transfer(uuid,uuid,uuid,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_attest_payroll_document_transfer(uuid,uuid,uuid,text,uuid) to service_role;

-- Authorized org owners can inspect a fresh, nonmonetary mapping snapshot.
-- No actual provider, CSV export, salaries or payments are exposed.
create function public.leave_read_payroll_document_transfer(
 t uuid,p uuid,a uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare att public.leave_payroll_transfer_attestations%rowtype;
 current_source jsonb;status text;
begin
 if not exists(select 1 from public.organization_memberships
  where organization_id=t and user_id=a and active and role='owner')
 then raise exception 'LEAVE_TRANSFER_OWNER_REQUIRED' using errcode='42501';end if;
 select * into att from public.leave_payroll_transfer_attestations
 where tenant_id=t and packet_id=p;
 if not found then return jsonb_build_object('state','NOT_ATTESTED',
  'exportAuthorized',false,'transferExecuted',false,'payrollAuthorized',false);end if;
 if att.snapshot_sha256<>encode(sha256(convert_to(att.snapshot::text,'UTF8')),'hex')
 then raise exception 'LEAVE_TRANSFER_ATTESTATION_TAMPERED' using errcode='23514';end if;
 begin
  current_source:=codezero_private.leave_transfer_source_snapshot(t,p);
 exception when check_violation then
  return jsonb_build_object('state','STALE_OR_UNVERIFIED',
   'attestationId',att.id,'sha256',att.snapshot_sha256,
   'payrollAuthorized',false,'exportAuthorized',false,'transferExecuted',false);
 end;
 if current_source is distinct from att.snapshot then status:='STALE_OR_UNVERIFIED';
 else status:='READY_FOR_PROVIDER_CONFIGURATION';end if;
 return jsonb_build_object('state',status,'attestationId',att.id,
  'sha256',att.snapshot_sha256,
  'document',case when status='READY_FOR_PROVIDER_CONFIGURATION'
    then att.snapshot else null end,
  'payrollAuthorized',false,'exportAuthorized',false,'transferExecuted',false);
end $$;
revoke all on function public.leave_read_payroll_document_transfer(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_read_payroll_document_transfer(uuid,uuid,uuid) to service_role;
