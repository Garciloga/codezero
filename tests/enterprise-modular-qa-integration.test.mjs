import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const cert=read('lib/enterprise-qa-base-certification-server.ts');
const route=read('app/api/enterprise-modular/qa-base-certification/route.ts');
const controls=read('app/admin/direccion/cotizaciones/enterprise-qa-base-certification-controls.tsx');
const dossier=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
const term=read('lib/enterprise-test-paid-term-server.ts');
const lifecycle=read('lib/enterprise-test-webhook-server.ts');
const activation=read('lib/enterprise-qa-paid-contract-activation-server.ts');

test('manual certification remains independent and OFF unless QA quote and schema flags are enabled',()=>{
 assert.match(cert,/workspaceSandboxEnabled\(env\)/);
 assert.match(cert,/enterpriseQuoteOwnerActionsEnabled\(env\)/);
 assert.match(cert,/GARCILOGA_ENTERPRISE_QA_ACTIVATION_SCHEMA_VERIFIED==='1'/);
 assert.match(cert,/GARCILOGA_ENTERPRISE_QA_BASE_CERTIFICATION==='1'/);
 assert.match(route,/if\(!enterpriseQaBaseCertificationEnabled\(\)\)return fail\(404/);
 assert.match(activation,/GARCILOGA_ENTERPRISE_QA_LICENSE_ACTIVATION==='1'/);
});

test('commercial catalog certification only refers to two existing QA Enterprise Base rights',()=>{
 assert.match(cert,/baseKey='plan_enterprise'/);
 assert.match(cert,/expectedKeys=\['company_workspace','plan_enterprise'\]/);
 assert.match(cert,/data\.flow!=='legacy:organization-contract'/);
 assert.match(cert,/JSON\.stringify\(\[\.\.\.data\.entitlement_keys\]\.sort\(\)\)/);
 assert.match(cert,/data\.catalog_version/);
 assert.match(cert,/ENTERPRISE_PROPOSAL_VERSION/);
 assert.match(cert,/enterprise_modular_qa_certifications/);
 assert.match(cert,/QA_BASE_CERT_CATALOG_MISMATCH/);
 assert.doesNotMatch(cert,/['"]harkat_commercial['"]|['"]finance_pro['"]|['"]nara_copilot['"]|['"]workforce_pro['"]/);
});

test('no bundle or add-on module can inherit base-only QA certification',()=>{
 assert.match(cert,/detail\.base!=='enterprise'/);
 assert.match(cert,/detail\.bundle!==null/);
 assert.match(cert,/detail\.modules\.length!==0/);
 assert.match(cert,/detail\.quote\.state!=='owner_approved'/);
 assert.match(cert,/detail\.amountVerified/);
 assert.match(cert,/Date\.parse\(detail\.quote\.expiresAt\)<=Date\.now\(\)/);
});

test('the verified platform owner must confirm certification for the exact quote',()=>{
 assert.match(cert,/reviewOwnerDetail\(quoteId\)/);
 assert.match(cert,/requireOwner\(args\.ownerId\)/);
 assert.match(cert,/platformInternalOrganizationForOwner\(args\.ownerId\)/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/user\.email_confirmed_at/);
 assert.match(route,/boundedForm\(req,2048\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/I_CERTIFY_QA_ENTERPRISE_BASE_ONLY/);
 assert.match(route,/form\.getAll\(x\)\.length!==1/);
 assert.match(route,/no-store/);
});

test('owner dossier connects quote certification, paid invoice and explicit QA activation',()=>{
 assert.match(dossier,/readEnterpriseQaBaseCertification\(quoteId\)/);
 assert.match(dossier,/EnterpriseQaBaseCertificationControls/);
 assert.match(dossier,/qaBaseCertificationFailed/);
 assert.match(dossier,/EnterpriseQaActivationControls/);
 assert.match(dossier,/readEnterpriseOwnerTestPaidTerms\(quoteId,detail\.quote\.organizationId\)/);
 assert.match(controls,/useState\(props\.initialState\)/);
 assert.match(controls,/!confirmed/);
 assert.match(controls,/qa-base-certification/);
 assert.match(controls,/data\.enablesLiveSales!==false/);
 assert.doesNotMatch(controls,/fetch\([^)]*qa-paid-activation/);
});

test('paid term replay binds the exact period end and refuses forged annual terms',()=>{
 assert.match(term,/paid_through/);
 assert.match(term,/Date\.parse\(String\(other\.paid_through\)\)===t\.paidThroughEpochSeconds\*1000/);
 assert.match(term,/TEST_PAID_TERM_DUPLICATE_MISMATCH/);
 assert.match(lifecycle,/saveEnterpriseTestPaidTerm\(/);
 assert.match(lifecycle,/enterpriseTestPaidTermsEnabled\(\)/);
});
