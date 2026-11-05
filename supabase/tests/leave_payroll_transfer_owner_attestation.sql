-- QA-only: complete two-person nonmonetary payroll packet lifecycle. ALWAYS ROLLBACK.
begin;
do $qa$
declare tenant uuid; maker uuid; checker uuid; worker uuid; outsider uuid;
 emp uuid; policy uuid; shift_id uuid; leave_id uuid; receipt jsonb; review jsonb;
 draft_id uuid; period_id uuid; packet1 jsonb; packet2 jsonb; review_response jsonb;
 response jsonb; packet_id uuid; idem uuid:=gen_random_uuid(); reviewer_key uuid:=gen_random_uuid();
 concept_ok uuid;concept_wrong uuid;mapped uuid;map_key uuid:=gen_random_uuid();map_review jsonb;source_class text[];
 owner_record jsonb;owner_replay jsonb;owner_view jsonb;owner_key uuid:=gen_random_uuid();
begin
 select id into maker from auth.users order by id limit 1;
 select id into checker from auth.users order by id offset 1 limit 1;
 select id into worker from auth.users order by id offset 2 limit 1;
 select id into outsider from auth.users order by id offset 3 limit 1;
 if outsider is null then raise exception 'QA_NEEDS_FOUR_AUTH_USERS';end if;
 insert into public.organizations(name) values('QA Time Off Payroll Packet') returning id into tenant;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(tenant,maker,'admin','QA Maker',true),(tenant,checker,'owner','QA Checker',true),
 (tenant,worker,'learner','QA Employee',true),(tenant,outsider,'supervisor','QA Outsider',true);
 insert into public.tt_employees(organization_id,user_id,employee_number,display_name,timezone,hired_on)
 values(tenant,worker,'QA-PACKET-EMP','QA Worker','UTC','2023-01-01') returning id into emp;
 insert into public.time_off_policies(tenant_id,name,category,jurisdiction_code)
 values(tenant,'QA Unpaid Window','UNPAID_LEAVE','EU_STD') returning id into policy;
 perform public.leave_assign_policy(tenant,emp,policy,maker,'2026-01-01',null);
 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(tenant,emp,'2026-10-20T09:00:00Z','2026-10-20T17:00:00Z',0) returning id into shift_id;
 leave_id:=public.leave_submit_partial_request(tenant,emp,policy,worker,'2026-10-20',
  'HOURLY',2,0.25,'QA payroll evidence',null,null,null,'[]'::jsonb,gen_random_uuid(),
  shift_id,'2026-10-20T11:00:00Z','2026-10-20T13:00:00Z');
 perform public.leave_advance_approval(tenant,leave_id,maker,'APPROVE',null,gen_random_uuid());
 insert into public.tt_work_sessions(
 organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values
 (tenant,emp,shift_id,'2026-10-20T09:00:00Z','2026-10-20T11:00:00Z','COMPLETED','2026-10-20'),
 (tenant,emp,shift_id,'2026-10-20T13:00:00Z','2026-10-20T17:00:00Z','COMPLETED','2026-10-20');
 receipt:=public.leave_capture_shift_reconciliation(tenant,shift_id,maker);
 if receipt->>'state'<>'COVERED' then raise exception 'QA_RECEIPT_NOT_READY';end if;
 review:=public.leave_review_reconciliation(tenant,(receipt->>'id')::uuid,maker,'VALIDATE_EVIDENCE',
   'Verified leave and both clock-in segments',gen_random_uuid());
 draft_id:=(review->>'handoffDraftId')::uuid;
 if draft_id is null then raise exception 'QA_DRAFT_MISSING';end if;
 insert into public.tt_payroll_periods(organization_id,starts_on,ends_on,status)
 values(tenant,'2026-10-01','2026-10-31','OPEN') returning id into period_id;
 packet1:=public.leave_build_payroll_packet(tenant,period_id,maker,array[draft_id],idem);
 if packet1->>'reviewState'<>'PENDING_INDEPENDENT_REVIEW' or
    char_length(packet1->>'manifestSha256')<>64 or
    (packet1->>'itemCount')::int<>1 then raise exception 'QA_BAD_PACKET:%',packet1;end if;
 packet_id:=(packet1->>'packetId')::uuid;
 packet2:=public.leave_build_payroll_packet(tenant,period_id,maker,array[draft_id],idem);
 if packet2->>'replayed'<>'true' or packet2->>'packetId'<>packet1->>'packetId'
 then raise exception 'QA_PACKET_NOT_IDEMPOTENT:%',packet2;end if;
 if (select count(*) from public.leave_payroll_packets where tenant_id=tenant)<>1
 then raise exception 'QA_DUPLICATE_PACKET';end if;
 begin
  perform public.leave_build_payroll_packet(tenant,period_id,maker,array[draft_id],gen_random_uuid());
  raise exception 'QA_DUPLICATE_DRAFT_IN_PENDING_PACKET_ALLOWED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_PACKET_DRAFT_ALREADY_PACKAGED%' then raise;end if;
 end;
 begin
  perform public.leave_review_payroll_packet(tenant,packet_id,maker,
   'ACKNOWLEDGE_FOR_PAYROLL_REVIEW','Same person must not verify',gen_random_uuid());
  raise exception 'QA_SELF_REVIEW_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_PACKET_SELF_REVIEW_FORBIDDEN%' then raise;end if;
 end;
 begin
  perform public.leave_review_payroll_packet(tenant,packet_id,outsider,
   'ACKNOWLEDGE_FOR_PAYROLL_REVIEW','Supervisor cannot check',gen_random_uuid());
  raise exception 'QA_NONADMIN_REVIEW_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_PACKET_REVIEW_ADMIN_REQUIRED%' then raise;end if;
 end;
 review_response:=public.leave_review_payroll_packet(tenant,packet_id,checker,
  'RETURN_FOR_REWORK','Please recheck the documentary package',reviewer_key);
 if review_response->>'decision'<>'RETURN_FOR_REWORK' then raise exception 'QA_PACKET_RETURN_FAILED';end if;
 if (select count(*) from public.leave_payroll_packet_reviews where tenant_id=tenant)<>1
 then raise exception 'QA_RETURN_NOT_AUDITED';end if;
 -- Repackaging a returned draft is allowed, but never while a pending packet exists.
 packet2:=public.leave_build_payroll_packet(tenant,period_id,maker,array[draft_id],gen_random_uuid());
 if packet2->>'replayed'<>'false' then raise exception 'QA_REISSUE_AFTER_RETURN_FAILED';end if;
 packet_id:=(packet2->>'packetId')::uuid;
 -- An unexpected punch before independent review invalidates the packet.
 -- The subtransaction rolls back only this malicious/late punch.
 begin
  insert into public.tt_work_sessions(
  organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
  values(tenant,emp,shift_id,'2026-10-20T10:00:00Z','2026-10-20T10:30:00Z','COMPLETED','2026-10-20');
  perform public.leave_review_payroll_packet(tenant,packet_id,checker,
   'ACKNOWLEDGE_FOR_PAYROLL_REVIEW','Must reject changed original evidence',gen_random_uuid());
  raise exception 'QA_STALE_PACKET_INDEPENDENT_REVIEW_ALLOWED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_PACKET_STALE_DRAFT:STALE_SOURCE%'
  then raise;end if;
 end;
 review_response:=public.leave_review_payroll_packet(tenant,packet_id,checker,
  'ACKNOWLEDGE_FOR_PAYROLL_REVIEW','Second reviewer has examined each source',gen_random_uuid());
 if review_response->>'payrollAuthorized'<>'false' or
    review_response->>'decision'<>'ACKNOWLEDGE_FOR_PAYROLL_REVIEW'
 then raise exception 'QA_PACKET_ACK_BAD:%',review_response;end if;

 concept_ok:=public.leave_create_payroll_concept(
  tenant,maker,'UNPAID_WINDOW','Unpaid leave evidence','UNPAID_LEAVE','EU_STD');
 if concept_ok is null then raise exception 'QA_CONCEPT_NOT_CREATED';end if;
 if public.leave_create_payroll_concept(
  tenant,maker,'UNPAID_WINDOW','Unpaid leave evidence','UNPAID_LEAVE','EU_STD')<>concept_ok
 then raise exception 'QA_CONCEPT_NOT_IDEMPOTENT';end if;
 concept_wrong:=public.leave_create_payroll_concept(
  tenant,maker,'VACATION_LABEL','Vacation classification','VACATION_STATUTORY','MX_LFT');
 begin
  perform public.leave_list_payroll_concepts(gen_random_uuid(),maker,packet_id);
  raise exception 'QA_CONCEPT_LIST_CROSS_TENANT_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_CONCEPT_LIST_FORBIDDEN%' then raise;end if;
 end;
 begin
  perform public.leave_map_payroll_concept(tenant,packet_id,draft_id,
    concept_wrong,maker,gen_random_uuid());
  raise exception 'QA_INCORRECT_SOURCE_CATEGORY_ALLOWED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_MAP_CATEGORY_MISMATCH%' then raise;end if;
 end;
 begin
  perform public.leave_review_payroll_concepts(tenant,packet_id,checker,
    'ACKNOWLEDGE_CONCEPT_MAPPING','Incomplete: no mappings',gen_random_uuid());
  raise exception 'QA_INCOMPLETE_MAPPING_APPROVED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_CONCEPT_MAPPING_INCOMPLETE%' then raise;end if;
 end;
 mapped:=public.leave_map_payroll_concept(tenant,packet_id,draft_id,concept_ok,maker,map_key);
 if public.leave_map_payroll_concept(tenant,packet_id,draft_id,concept_ok,maker,map_key)<>mapped
 then raise exception 'QA_MAPPING_NOT_IDEMPOTENT';end if;
 begin
  perform public.leave_map_payroll_concept(tenant,packet_id,draft_id,concept_ok,maker,gen_random_uuid());
  raise exception 'QA_DOUBLE_CLASSIFICATION_ALLOWED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_MAP_ALREADY_ASSIGNED%' then raise;end if;
 end;
 begin
  perform public.leave_review_payroll_concepts(tenant,packet_id,maker,
    'ACKNOWLEDGE_CONCEPT_MAPPING','Maker self review not valid',gen_random_uuid());
  raise exception 'QA_MAPPING_SELF_REVIEW_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_CONCEPT_SELF_REVIEW_FORBIDDEN%' then raise;end if;
 end;
 begin
  perform public.leave_review_payroll_concepts(tenant,packet_id,outsider,
    'ACKNOWLEDGE_CONCEPT_MAPPING','Supervisor cannot review',gen_random_uuid());
  raise exception 'QA_MAPPING_OUTSIDER_ALLOWED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_CONCEPT_REVIEW_FORBIDDEN%' then raise;end if;
 end;
 response:=public.leave_list_payroll_concepts(tenant,checker,packet_id);
 if response->'items'->0->>'code'<>'UNPAID_WINDOW' or
    response->'items'->0->'sourceClass'->>0<>'UNPAID_LEAVE'
 then raise exception 'QA_CONCEPT_LIST_WRONG:%',response;end if;
 map_review:=public.leave_review_payroll_concepts(tenant,packet_id,checker,
  'ACKNOWLEDGE_CONCEPT_MAPPING','Validated original unpaid leave jurisdiction',gen_random_uuid());
 if map_review->>'payrollAuthorized'<>'false' or
    map_review->>'exportAuthorized'<>'false' then raise exception 'QA_MAPPING_APPROVED_PAYMENT';end if;
 if (select count(*) from public.leave_payroll_concept_reviews where tenant_id=tenant)<>1
 then raise exception 'QA_MAPPING_REVIEW_MISSING';end if;

 -- The final tenant owner attestation is independent of mapping authorship.
 begin
  perform public.leave_attest_payroll_document_transfer(tenant,packet_id,maker,
    'An admin cannot attest on behalf of an owner',gen_random_uuid());
  raise exception 'QA_NON_OWNER_ATTESTATION_ACCEPTED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_TRANSFER_OWNER_REQUIRED%' then raise;end if;
 end;
 update public.organization_memberships set role='owner'
 where organization_id=tenant and user_id=maker;
 begin
  perform public.leave_attest_payroll_document_transfer(tenant,packet_id,maker,
    'The mapper cannot independently attest',gen_random_uuid());
  raise exception 'QA_MAPPER_SELF_ATTESTED';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_TRANSFER_INDEPENDENT_OWNER_REQUIRED%' then raise;end if;
 end;
 update public.organization_memberships set role='admin'
 where organization_id=tenant and user_id=maker;
 owner_record:=public.leave_attest_payroll_document_transfer(tenant,packet_id,checker,
    'I inspected the documented legal mapping and its source evidence',owner_key);
 if owner_record->>'payrollAuthorized'<>'false' or
    owner_record->>'exportAuthorized'<>'false' or
    owner_record->>'transferExecuted'<>'false' or
    length(owner_record->>'sha256')<>64
 then raise exception 'QA_ATTESTATION_IS_PAYMENT:%',owner_record;end if;
 owner_replay:=public.leave_attest_payroll_document_transfer(tenant,packet_id,checker,
    'I inspected the documented legal mapping and its source evidence',owner_key);
 if owner_replay->>'replayed'<>'true' or
   owner_replay->>'attestationId'<>owner_record->>'attestationId'
 then raise exception 'QA_OWNER_ATTESTATION_DUPLICATED';end if;
 owner_view:=public.leave_read_payroll_document_transfer(tenant,packet_id,checker);
 if owner_view->>'state'<>'READY_FOR_PROVIDER_CONFIGURATION' or
   jsonb_array_length(owner_view->'document'->'items')<>1 or
   owner_view->'document'->'items'->0->>'classificationCode'<>'UNPAID_WINDOW'
 then raise exception 'QA_TRANSFER_ADAPTER_DOCUMENT_BAD:%',owner_view;end if;
 if owner_view->>'transferExecuted'<>'false' then
  raise exception 'QA_TRANSFER_EXECUTED_AUTOMATICALLY';end if;
 begin
  perform public.leave_read_payroll_document_transfer(tenant,packet_id,maker);
  raise exception 'QA_NON_OWNER_READ_TRANSFER';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_TRANSFER_OWNER_REQUIRED%' then raise;end if;
 end;
 begin
  update public.leave_payroll_transfer_attestations
   set snapshot='{}'::jsonb where tenant_id=tenant;
  raise exception 'QA_TRANSFER_ATTESTATION_MUTABLE';
 exception when sqlstate '55000' then null;end;

 begin
  perform public.leave_map_payroll_concept(tenant,packet_id,draft_id,concept_ok,maker,gen_random_uuid());
  raise exception 'QA_MAP_AMENDED_AFTER_REVIEW';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_MAP_ALREADY_REVIEWED%' then raise;end if;
 end;
 begin
  update public.leave_payroll_concept_assignments as x set concept_id=concept_wrong
   where x.tenant_id=tenant and x.packet_id=(packet2->>'packetId')::uuid;
  raise exception 'QA_CONCEPT_MAPPING_MUTABLE';
 exception when sqlstate '55000' then null;end;

 response:=public.leave_list_payroll_packets(tenant,maker,100);
 if jsonb_array_length(response)<>2 or response->0->>'handoffState'<>'CLASSIFIED_AND_REVIEWED'
 then raise exception 'QA_LIST_PACKET_BAD:%',response;end if;
 if response->0->>'payrollAuthorized'<>'false' or response->0->>'paid'<>'false'
 then raise exception 'QA_LIST_MISTAKEN_PAYMENT';end if;
 begin
  perform public.leave_build_payroll_packet(tenant,period_id,maker,array[draft_id],gen_random_uuid());
  raise exception 'QA_ACKNOWLEDGED_DRAFT_REPACKAGED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_PACKET_DRAFT_ALREADY_PACKAGED%' then raise;end if;
 end;
 begin
  update public.leave_payroll_packets set manifest='{}'::jsonb where id=packet_id;
  raise exception 'QA_PACKET_MANIFEST_MUTABLE';
 exception when sqlstate '55000' then null;end;
 begin
  update public.leave_payroll_packet_reviews as reviewed set reason='tampered' where reviewed.packet_id=(packet2->>'packetId')::uuid;
  raise exception 'QA_PACKET_REVIEW_MUTABLE';
 exception when sqlstate '55000' then null;end;
 -- Source changed after acknowledgement: documented packet must no longer be current.
 insert into public.tt_work_sessions(
 organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values(tenant,emp,shift_id,'2026-10-20T09:30:00Z','2026-10-20T10:00:00Z','COMPLETED','2026-10-20');
 -- The acknowledged classification remains historical; the source is stale.
 begin
  perform public.leave_map_payroll_concept(tenant,packet_id,draft_id,concept_ok,maker,gen_random_uuid());
  raise exception 'QA_MAPPING_CHANGED_AFTER_APPROVAL';
 exception when check_violation then null;end;
 response:=public.leave_list_payroll_packets(tenant,maker,100);
 if response->0->>'handoffState'<>'STALE' then raise exception 'QA_STALE_PACKET_NOT_FLAGGED:%',response;end if;
 owner_view:=public.leave_read_payroll_document_transfer(tenant,packet_id,checker);
 if owner_view->>'state'<>'STALE_OR_UNVERIFIED' or
   owner_view->>'document' is not null
 then raise exception 'QA_STALE_TRANSFER_DOCUMENT_EXPOSED:%',owner_view;end if;

 -- The package cannot be prepared for the wrong payroll calendar range.
 insert into public.tt_payroll_periods(organization_id,starts_on,ends_on,status)
 values(tenant,'2026-09-01','2026-09-30','OPEN') returning id into period_id;
 begin
  perform public.leave_build_payroll_packet(tenant,period_id,maker,array[draft_id],gen_random_uuid());
  raise exception 'QA_PAYROLL_WRONG_DATE_PACKET_CREATED';
 exception when check_violation then
  if sqlerrm not like '%LEAVE_PACKET_DRAFT_INELIGIBLE:PAYROLL_DATE_MISMATCH%'
  then raise;end if;
 end;
 -- An unauthorized tenant cannot read this organization's packages.
 begin
  perform public.leave_list_payroll_packets(gen_random_uuid(),maker,50);
  raise exception 'QA_CROSS_TENANT_PACKETS_VISIBLE';
 exception when insufficient_privilege then
  if sqlerrm not like '%LEAVE_PACKET_LIST_ADMIN_REQUIRED%' then raise;end if;
 end;
 -- No payable payroll export or timecard is ever produced by packet lifecycle.
 if (select count(*) from public.tt_payroll_exports where organization_id=tenant)<>0
 or (select count(*) from public.tt_calculated_timecards where organization_id=tenant)<>0
 then raise exception 'QA_PACKET_POSTED_PAYROLL';end if;
 set constraints all immediate;
end $qa$;
rollback;