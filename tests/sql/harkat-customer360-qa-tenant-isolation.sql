-- QA-only, non-destructive multi-tenant Customer 360 proof.
-- Run as service_role on Supabase QA; NEVER apply as a schema migration.
-- The inner subtransaction always rolls back temporary CRM accounts and draft rows.
-- No organization, membership, support ticket, invoice or real payment is modified.
do $qa$
declare
 v_owner uuid;
 v_orga uuid;
 v_orgb uuid;
 v_acca uuid:=gen_random_uuid();
 v_accb uuid:=gen_random_uuid();
 v_acc_lead uuid:=gen_random_uuid();
 v_usage_a jsonb;
 v_usage_b jsonb;
 v_support_a jsonb;
 v_support_b jsonb;
 v_pulse_a jsonb;
 v_pulse_b jsonb;
 v_payment_a jsonb;
 v_payment_b jsonb;
 v_draft_a jsonb;
 v_draft_b jsonb;
 v_wrong_account boolean:=false;
begin
 select p.id into v_owner from public.profiles p
 where p.role='owner' and p.status='active'
  and codezero_private.is_platform_staff(p.id)
 order by p.id limit 1;
 select m.organization_id into v_orga
 from public.organization_memberships m
 join public.organizations o on o.id=m.organization_id
 where m.active=true and o.active=true
 order by m.organization_id limit 1;
 select m.organization_id into v_orgb
 from public.organization_memberships m
 join public.organizations o on o.id=m.organization_id
 where m.active=true and o.active=true and m.organization_id<>v_orga
 order by m.organization_id limit 1;
 if v_owner is null or v_orga is null or v_orgb is null or v_orga=v_orgb
 then raise exception 'QA_REQUIRES_OWNER_AND_TWO_ACTIVE_ORGANIZATIONS'; end if;
 begin
  insert into public.crm_accounts(id,name,source,stage,organization_id,owner_id,closed_at)
  values
   (v_acca,'QA Tenant A rollback '||v_acca::text,'web','won',v_orga,v_owner,now()-interval '40 days'),
   (v_accb,'QA Tenant B rollback '||v_accb::text,'web','won',v_orgb,v_owner,now()-interval '40 days'),
   (v_acc_lead,'QA Not Won rollback '||v_acc_lead::text,'web','lead',v_orga,v_owner,null);

  v_usage_a:=public.crm_customer_usage_snapshot(v_acca);
  v_usage_b:=public.crm_customer_usage_snapshot(v_accb);
  if v_usage_a->>'account_id' is distinct from v_acca::text
    or v_usage_b->>'account_id' is distinct from v_accb::text
    or v_usage_a->>'organization_id' is distinct from v_orga::text
    or v_usage_b->>'organization_id' is distinct from v_orgb::text
  then raise exception 'QA_TENANT_USAGE_SCOPE_FAILED'; end if;
  if public.crm_customer_usage_snapshot(v_acc_lead) is not null
  then raise exception 'QA_NON_CUSTOMER_USAGE_LEAK'; end if;

  v_support_a:=public.crm_customer_support_summary(v_acca);
  v_support_b:=public.crm_customer_support_summary(v_accb);
  if (v_support_a->>'total')::integer<>0
   or (v_support_b->>'total')::integer<>0
  then raise exception 'QA_TENANT_SUPPORT_LEAK'; end if;

  v_pulse_a:=public.crm_customer_pulse_summary(v_acca);
  v_pulse_b:=public.crm_customer_pulse_summary(v_accb);
  if (v_pulse_a->>'responses')::integer<>0
   or (v_pulse_b->>'responses')::integer<>0
   or (v_pulse_a->>'threshold_met')::boolean
   or (v_pulse_b->>'threshold_met')::boolean
   or v_pulse_a->>'csat_average' is not null
   or v_pulse_b->>'nps_score' is not null
  then raise exception 'QA_TENANT_PULSE_SCOPE_FAILED'; end if;
  if public.crm_customer_pulse_summary(v_acc_lead) is not null
  then raise exception 'QA_NON_CUSTOMER_PULSE_LEAK'; end if;

  v_payment_a:=public.crm_customer_payment_reconciliation(v_acca);
  v_payment_b:=public.crm_customer_payment_reconciliation(v_accb);
  if v_payment_a->>'status'<>'no_live_receipt'
   or v_payment_b->>'status'<>'no_live_receipt'
  then raise exception 'QA_UNEXPECTED_LIVE_PAYMENT_EVIDENCE'; end if;
  if public.crm_customer_payment_reconciliation(v_acc_lead) is not null
  then raise exception 'QA_NON_CUSTOMER_PAYMENT_LEAK'; end if;

  v_draft_a:=public.crm_capture_customer_success_draft(
   v_acca,v_owner,'onboarding_create','info',
   'QA Tenant A onboarding check',
   'This QA draft verifies account-isolated Customer Success retention.');
  v_draft_b:=public.crm_capture_customer_success_draft(
   v_accb,v_owner,'onboarding_create','info',
   'QA Tenant B onboarding check',
   'This QA draft verifies account-isolated Customer Success retention.');
  if (v_draft_a->>'created')::boolean is distinct from true
   or (v_draft_b->>'created')::boolean is distinct from true
   or v_draft_a->>'draft_id'=v_draft_b->>'draft_id'
  then raise exception 'QA_DRAFT_ACCOUNT_ISOLATION_FAILED'; end if;
  begin
   perform public.crm_archive_customer_success_draft(
    v_accb,v_owner,(v_draft_a->>'draft_id')::uuid);
  exception when others then
   v_wrong_account:=(sqlerrm='DRAFT_NOT_FOUND_OR_ARCHIVED');
  end;
  if not v_wrong_account then raise exception 'QA_CROSS_TENANT_DRAFT_ARCHIVE_ALLOWED'; end if;
  if not exists(select 1 from public.crm_customer_success_drafts d
      where d.id=(v_draft_a->>'draft_id')::uuid
       and d.account_id=v_acca and d.status='draft')
  then raise exception 'QA_TENANT_DRAFT_CHANGED'; end if;

  raise exception 'QA_CUSTOMER360_SCOPE_ROLLBACK';
 exception when raise_exception then
  if sqlerrm<>'QA_CUSTOMER360_SCOPE_ROLLBACK' then raise; end if;
 end;
end $qa$;
