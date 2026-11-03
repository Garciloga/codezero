import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('native assessment bridge requires same verified person and tenant',async()=>{
 const [api,consent,sql]=await Promise.all([
  read('app/api/admin/crm/talent/evidence/route.ts'),
  read('app/api/talent/consentimiento/route.ts'),
  read('supabase/manual/20261103_talent_employer_evidence_bridge.sql')
 ]);
 assert.match(consent,/consented_by:accept/);
 assert.match(api,/talent_candidate_profiles/);
 assert.match(api,/matchedProfile\.data\.candidate_id/);
 assert.match(api,/talent05_revisions/);
 assert.match(api,/human_validated/);
 assert.match(api,/simulationCard\(/);
 assert.match(api,/talent_interviews/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public.talent_employer_case_evidence/);
});
test('evidence disclosure is optional and revocable',async()=>{
 const [owner,consent,ui,buyer]=await Promise.all([
  read('app/api/admin/crm/talent/evidence/route.ts'),
  read('app/api/talent/consentimiento/route.ts'),
  read('app/talent/consentimiento/panel.tsx'),
  read('app/api/talent/empresa/[organizationId]/requests/route.ts')
 ]);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(owner,/evidence_sharing_granted_at/);
 assert.match(owner,/candidateShareEligible/);
 assert.match(consent,/grant_evidence/);
 assert.match(consent,/revoke_evidence/);
 assert.match(ui,/Retirar permiso de evidencias/);
 assert.match(buyer,/share_approved/);
 assert.match(buyer,/evidence_sharing_revoked_at/);
 assert.match(buyer,/candidateShareEligible/);
});
test('B2B invoices use manual split milestones and Stripe Tax with signed test/live reconciliation',async()=>{
 const [stripe,owner,webhook,sql,client,legacy]=await Promise.all([
  read('lib/talent/employer-commercial-billing.ts'),
  read('app/api/admin/crm/talent/finance/route.ts'),
  read('lib/talent/employer-service-webhook.ts'),
  read('supabase/manual/20261103_talent_employer_fee_milestones.sql'),
  read('app/api/talent/empresa/[organizationId]/payment/route.ts'),
  read('app/api/admin/crm/talent/billing/route.ts')
 ]);
 assert.match(stripe,/employerStripeQAEnabled/);
 assert.match(stripe,/liveBillingEnabled/);
 assert.match(stripe,/automatic_tax:\{enabled:true\}/);
 assert.match(stripe,/tax_behavior:'exclusive'/);
 assert.match(stripe,/invoices\.finalizeInvoice/);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(owner,/talent_employer_plan_fee/);
 assert.match(owner,/action==='prepare'/);
 assert.match(owner,/action==='finalize'/);
 assert.match(owner,/action==='send'/);
 assert.match(webhook,/constructEvent/);
 assert.match(webhook,/livemode/);
 assert.match(webhook,/talent_employer_apply_invoice_event/);
 assert.match(sql,/TALENT_QUOTE_CAP_EXCEEDED/);
 assert.match(sql,/enable row level security/);
 assert.match(client,/employerAccess\(organizationId\)/);
 assert.match(client,/target\.hostname!=='invoice\.stripe\.com'/);
 assert.match(legacy,/TALENT_USE_MILESTONE_BILLING/);
});
test('withdrawal is transactionally audited and removes existing evidence publication',async()=>{
 const migration=await read('supabase/manual/20261103_talent_employer_evidence_consent_audit.sql');
 assert.match(migration,/grant_evidence/);
 assert.match(migration,/revoke_evidence/);
 assert.match(migration,/talent_employer_depublish_evidence_on_withdrawal/);
 assert.match(migration,/share_approved=false/);
 assert.match(migration,/enable row level security|security invoker/);
});

test('B2B candidate lifecycle remains owner-operated through hires and guarantees',async()=>{
 const [owner,buyer,operations,atomic]=await Promise.all([
  read('app/api/admin/crm/talent/operations/route.ts'),
  read('app/api/talent/empresa/[organizationId]/cases/route.ts'),
  read('supabase/manual/20261103_talent_employer_operations_end_to_end.sql'),
  read('supabase/manual/20261103_talent_employer_replacement_atomic.sql')
 ]);
 assert.match(owner,/staff\.profile\.role!=='owner'/);
 assert.match(owner,/talent_employer_confirm_hire/);
 assert.match(owner,/candidateShareEligible/);
 assert.match(buyer,/employerAccess\(organizationId\)/);
 assert.match(buyer,/activeLinks/);
 assert.match(buyer,/talent_employer_request_replacement/);
 assert.match(operations,/openings/);
 assert.match(operations,/for update/);
 assert.match(atomic,/TALENT_GUARANTEE_EXPIRED/);
});
