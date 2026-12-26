import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('docs/commercial/sql/ENTERPRISE_MODULAR_QA_CONTRACT_ACTIVATION_ONLY_20261105.sql');
const patch=read('docs/commercial/sql/ENTERPRISE_MODULAR_QA_ACTIVATION_PRESERVE_FREE_RIGHTS_20261105.sql');
const smoke=read('docs/commercial/sql/ENTERPRISE_MODULAR_QA_ACTIVATION_SMOKE_ROLLBACK_20261105.sql');
const service=read('lib/enterprise-qa-paid-contract-activation-server.ts');
const route=read('app/api/enterprise-modular/qa-paid-activation/route.ts');
const ui=read('app/admin/direccion/cotizaciones/enterprise-qa-activation-controls.tsx');
const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');

test('QA activation is OFF without independent owner, schema and TEST payment flags',()=>{
 assert.match(service,/workspaceSandboxEnabled\(env\)/);
 assert.match(service,/enterpriseQuoteOwnerActionsEnabled\(env\)/);
 assert.match(service,/enterpriseTestPaidTermsEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_LICENSE_ACTIVATION==='1'/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_ACTIVATION_SCHEMA_VERIFIED==='1'/);
 assert.match(route,/if\(!enterpriseQaPaidActivationEnabled\(\)\)return fail\(404/);
});

test('actual entitlements granted atomically only by service-only owner verified RPC',()=>{
 assert.match(sql,/SECURITY INVOKER SET search_path=''/);
 assert.match(sql,/FOR UPDATE OF q/);
 assert.match(sql,/FOR UPDATE/);
 assert.match(sql,/enterprise_modular_test_paid_terms/);
 assert.match(sql,/v_q\.current_state<>'owner_approved'/);
 assert.match(sql,/v_q\.owner_approved_by IS DISTINCT FROM p_actor_id/);
 assert.match(sql,/QA_ACTIVATION_VERIFIED_OWNER_REQUIRED/);
 assert.match(sql,/v_paid\.annual_pretax_cents<>v_total/);
 assert.match(sql,/QA_ACTIVATION_LEGACY_MIGRATION_REQUIRED/);
 assert.match(sql,/QA_ACTIVATION_MODULE_NOT_CERTIFIED/);
 assert.match(sql,/QA_ACTIVATION_CATALOG_CERTIFICATE_CHANGED/);
 assert.match(sql,/INSERT INTO public\.organization_module_entitlements/);
 assert.match(sql,/GET DIAGNOSTICS v_active = ROW_COUNT/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.enterprise_modular_qa_apply_paid_contract/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.enterprise_modular_qa_apply_paid_contract/);
 assert.match(sql,/TO service_role/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.doesNotMatch(sql,/CREATE POLICY.*TO authenticated/);
});

test('free launch rights are preserved while paid or overlapping grants are blocked',()=>{
 assert.match(patch,/launch_included_unbilled_20261104/);
 assert.match(patch,/QA_ACTIVATION_LEGACY_MIGRATION_REQUIRED/);
 assert.match(patch,/QA_ACTIVATION_EXISTING_RIGHT_COLLISION/);
 assert.doesNotMatch(patch,/UPDATE public\.organization_module_entitlements|ON CONFLICT.*DO UPDATE/);
});
test('certification requires canonical catalog exact keys and owner certification, not client selection',()=>{
 assert.match(sql,/enterprise_modular_qa_certifications/);
 assert.match(sql,/c\.certified_by=p_actor_id/);
 assert.match(sql,/v_catalog\.catalog_version<>v_cert\.catalog_version/);
 assert.match(sql,/v_catalog\.entitlement_keys<>v_cert\.entitlement_keys/);
 assert.match(sql,/QA_ACTIVATION_BASE_NOT_CERTIFIED/);
 assert.match(sql,/base:enterprise/);
 assert.match(sql,/plan_enterprise/);
 assert.match(sql,/time_tracking/);
 assert.doesNotMatch(sql,/request_snapshot->'entitlementKeys'/);
});
test('idempotent activation is one per organization and cannot overwrite legacy rights',()=>{
 assert.match(sql,/request_key uuid PRIMARY KEY/);
 assert.match(sql,/UNIQUE\(organization_id\)/);
 assert.match(sql,/QA_ACTIVATION_IDEMPOTENCY_CONFLICT/);
 assert.match(sql,/QA_ACTIVATION_ORGANIZATION_ALREADY_ACTIVATED/);
 assert.match(sql,/QA_ACTIVATION_APPEND_ONLY/);
 assert.match(sql,/BEFORE UPDATE OR DELETE/);
});
test('real QA roles, consent, no invoice, no mapping, replay and source preservation are tested',()=>{
 assert.match(smoke,/BEGIN;/);
 assert.match(smoke,/ROLLBACK;/);
 assert.match(smoke,/no verified paid invoice means no rights/);
 assert.match(smoke,/uncertified bundle cannot grant customer rights/);
 assert.match(smoke,/client manager cannot activate paid permissions/);
 assert.match(smoke,/certified TEST contract atomically grants exact existing QA rights/);
 assert.match(smoke,/same authorization replay does not duplicate rights/);
 assert.match(smoke,/pre-existing licenses block duplicate contract activation/);
 assert.match(smoke,/not executable by anonymous or signed-in browser roles/);
});
test('owner route requires login, email confirmation, CSRF and explicit consent',()=>{
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/boundedForm\(req,4096\)/);
 assert.match(route,/user\.email_confirmed_at/);
 assert.match(route,/I_APPROVE_QA_PAID_ENTITLEMENT_ACTIVATION/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/form\.getAll\(k\)\.length!==1/);
 assert.match(route,/ownerUserId:user\.id/);
 assert.match(route,/no-store/);
 assert.doesNotMatch(route,/STRIPE_SECRET_KEY\b|sk_live_|subscriptions\.update\(|refunds\.create\(/);
});
test('owner server revalidates membership, approved quote and exact tenant before RPC',()=>{
 assert.match(service,/reviewOwnerDetail\(args\.quoteId\)/);
 assert.match(service,/detail\.quote\.organizationId!==args\.organizationId/);
 assert.match(service,/detail\.quote\.state!=='owner_approved'/);
 assert.match(service,/detail\.quote\.revision!==args\.expectedRevision/);
 assert.match(service,/rpc\('enterprise_modular_qa_apply_paid_contract'/);
 assert.match(service,/p_actor_id:args\.ownerUserId/);
 assert.match(service,/result\.touchesLiveBilling!==false/);
});
test('owner UI never grants automatically, reuses operation id, and requires checked consent',()=>{
 assert.match(ui,/useRef/);
 assert.match(ui,/crypto\.randomUUID\(\)/);
 assert.match(ui,/!confirmed/);
 assert.match(ui,/I_APPROVE_QA_PAID_ENTITLEMENT_ACTIVATION/);
 assert.match(ui,/qa-paid-activation/);
 assert.match(page,/qaPaidActivationEnabled&&detail\.amountVerified/);
 assert.match(page,/detail\.quote\.state==='owner_approved'/);
 assert.match(page,/paidTermsEnabled&&!paidTermsFailed/);
 assert.match(page,/EnterpriseQaActivationControls/);
 assert.doesNotMatch(ui,/useEffect\(/);
});

test('a signed QA module certification is append-only and never silently remapped',()=>{
 const guard=read('docs/commercial/sql/ENTERPRISE_MODULAR_QA_CERTIFICATION_GUARD_20261105.sql');
 assert.match(guard,/QA_CERTIFICATION_DELETE_FORBIDDEN/);
 assert.match(guard,/QA_CERTIFICATION_ALREADY_FINAL/);
 assert.match(guard,/QA_CERTIFICATION_ONLY_APPROVAL_ALLOWED/);
 assert.match(guard,/NEW\.catalog_key IS DISTINCT FROM OLD\.catalog_key/);
 assert.match(guard,/NEW\.entitlement_keys IS DISTINCT FROM OLD\.entitlement_keys/);
 assert.match(guard,/BEFORE UPDATE OR DELETE/);
 assert.match(smoke,/certified module mapping cannot be deleted/);
 assert.match(smoke,/certified module mapping cannot be rewritten/);
});
