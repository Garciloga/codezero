-- Harkat Customer 360 end-to-end persistence contract (QA ONLY).
-- Uses existing active organizations; all new records are temporary and rolled back.
-- Tests real SQL writers, onboarding, separate tenant drafts, idempotence, audit receipts.
-- Does NOT contact users, charge money, run a live cron, or impersonate web sessions.
do $qa$
declare
 v_owner uuid;v_orga uuid;v_orgb uuid;
 v_a uuid:=gen_random_uuid();v_b uuid:=gen_random_uuid();v_lead uuid:=gen_random_uuid();
 v_manual jsonb;v_auto jsonb;v_auto_retry jsonb;v_other jsonb;
 v_claim jsonb;v_finish jsonb;v_second_claim jsonb;
 v_tasks integer;v_open integer;v_other_count integer;
 v_fail_cross boolean:=false;v_fail_lead boolean:=false;
 v_today date:=(now() at time zone 'America/Mexico_City')::date;
begin
 select p.id into v_owner from public.profiles p
 where p.role='owner' and p.status='active' and codezero_private.is_platform_staff(p.id)
 order by p.id limit 1;
 select m.organization_id into v_orga from public.organization_memberships m
 join public.organizations o on o.id=m.organization_id
 where m.active and o.active order by m.organization_id limit 1;
 select m.organization_id into v_orgb from public.organization_memberships m
 join public.organizations o on o.id=m.organization_id
 where m.active and o.active and m.organization_id<>v_orga
 order by m.organization_id limit 1;
 if v_owner is null or v_orga is null or v_orgb is null then
  raise exception 'QA_E2E_OWNER_OR_TENANTS_MISSING';
 end if;
 begin
  -- Two won accounts and a non-customer lead, all removed by rollback.
  insert into public.crm_accounts(id,name,source,stage,organization_id,owner_id,closed_at)
  values (v_a,'QA C360 lifecycle A '||v_a,'web','won',v_orga,v_owner,now()),
   (v_b,'QA C360 lifecycle B '||v_b,'web','won',v_orgb,v_owner,now()),
   (v_lead,'QA C360 lifecycle Lead '||v_lead,'web','lead',v_orga,v_owner,null);

  -- An account's explicit 7/30/60/90 onboarding ledger is attached only to it.
  insert into public.crm_customer_tasks(account_id,title,due_on,milestone_key,status,created_by)
  values(v_a,'QA onboarding first week',current_date+7,'onboarding_7','open',v_owner),
   (v_a,'QA onboarding first month',current_date+30,'onboarding_30','open',v_owner),
   (v_a,'QA onboarding second month',current_date+60,'onboarding_60','open',v_owner),
   (v_a,'QA onboarding quarter',current_date+90,'onboarding_90','open',v_owner);
  select count(*),count(*) filter(where status='open') into v_tasks,v_open
   from public.crm_customer_tasks where account_id=v_a and milestone_key is not null;
  if v_tasks<>4 or v_open<>4 then raise exception 'QA_E2E_ONBOARDING_NOT_CREATED'; end if;
  select count(*) into v_other_count from public.crm_customer_tasks where account_id=v_b;
  if v_other_count<>0 then raise exception 'QA_E2E_TENANT_TASK_LEAK'; end if;

  -- The manual follow-up and automatic suggestion belong to the same won account,
  -- but Nara must not replace or duplicate the owner's already-recorded action.
  v_manual:=public.crm_capture_customer_success_draft(v_a,v_owner,
   'onboarding_progress','medium','QA complete onboarding milestones',
   'Four onboarding milestones exist and require accountable review.');
  v_auto:=public.crm_capture_customer_success_autodraft(v_a,v_owner,
   'adoption_followup','medium','QA review customer adoption',
   'Verified partial adoption requires a non-automated customer review.');
  v_auto_retry:=public.crm_capture_customer_success_autodraft(v_a,v_owner,
   'adoption_followup','medium','QA review customer adoption',
   'Verified partial adoption requires a non-automated customer review.');
  v_other:=public.crm_capture_customer_success_autodraft(v_b,v_owner,
   'adoption_followup','medium','QA separate company adoption',
   'A distinct customer organization must have independent advice.');
  if (v_manual->>'created')::boolean is distinct from true or
     (v_auto->>'created')::boolean is distinct from true or
     (v_auto_retry->>'created')::boolean is distinct from false or
     (v_other->>'created')::boolean is distinct from true or
     v_auto->>'draft_id' is distinct from v_auto_retry->>'draft_id' or
     v_auto->>'draft_id' = v_other->>'draft_id'
  then raise exception 'QA_E2E_DRAFT_OR_DUPLICATE_FAILED'; end if;
  if not exists(
    select 1 from public.crm_customer_success_drafts d
    where d.account_id=v_a and d.id=(v_auto->>'draft_id')::uuid
     and d.created_source='nara_autopilot' and d.status='draft'
  ) or not exists(
    select 1 from public.crm_customer_success_drafts d
    where d.account_id=v_a and d.id=(v_manual->>'draft_id')::uuid
      and d.created_source='owner_manual'
  ) then raise exception 'QA_E2E_PROVENANCE_FAILED'; end if;

  begin
   perform public.crm_archive_customer_success_draft(v_b,v_owner,
      (v_auto->>'draft_id')::uuid);
  exception when others then
   v_fail_cross:=(sqlerrm='DRAFT_NOT_FOUND_OR_ARCHIVED'); end;
  if not v_fail_cross then raise exception 'QA_E2E_CROSS_TENANT_ARCHIVE_ALLOWED'; end if;
  begin
   perform public.crm_capture_customer_success_autodraft(v_lead,v_owner,
      'onboarding_create','info','QA invalid lead followup',
      'A lead without a won account must not receive success drafts.');
  exception when others then
   v_fail_lead:=(sqlerrm='CUSTOMER_NOT_LINKED'); end;
  if not v_fail_lead then raise exception 'QA_E2E_LEAD_AUTODRAFT_ALLOWED'; end if;

  perform public.crm_archive_customer_success_draft(
   v_a,v_owner,(v_auto->>'draft_id')::uuid);
  v_auto_retry:=public.crm_capture_customer_success_autodraft(v_a,v_owner,
   'adoption_followup','medium','QA review customer adoption',
   'Verified partial adoption requires a non-automated customer review.');
  if (v_auto_retry->>'created')::boolean is distinct from false or
    not exists(
      select 1 from public.crm_customer_success_drafts d
      where d.id=(v_auto->>'draft_id')::uuid and d.account_id=v_a
      and d.status='archived' and d.created_source='nara_autopilot'
    ) then raise exception 'QA_E2E_ARCHIVED_DRAFT_RESURRECTED'; end if;

  -- Record an internal synthetic monitor attempt, but never execute the real cron.
  v_claim:=public.crm_cs_monitor_claim(v_owner,v_today,0,1,2);
  if (v_claim->>'claimed')::boolean is distinct from true then
    raise exception 'QA_E2E_MONITOR_LEASE_NOT_GRANTED'; end if;
  v_finish:=public.crm_cs_monitor_finish(
    v_owner,(v_claim->>'run_id')::uuid,(v_claim->>'lease_token')::uuid,
    2,2,1,0,0
  );
  if v_finish->>'status' <> 'completed'
   then raise exception 'QA_E2E_MONITOR_RECEIPT_FAILED'; end if;
  v_second_claim:=public.crm_cs_monitor_claim(v_owner,v_today,0,1,2);
  if (v_second_claim->>'claimed')::boolean is distinct from false
   then raise exception 'QA_E2E_COMPLETED_SHARD_REPLAY_ALLOWED'; end if;

  -- Roll back EVERYTHING, even the synthetic monitor receipt.
  raise exception 'QA_C360_FULL_FLOW_ROLLBACK';
 exception when raise_exception then
  if sqlerrm<>'QA_C360_FULL_FLOW_ROLLBACK' then raise; end if;
 end;
end $qa$;
