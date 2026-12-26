#!/usr/bin/env node
/**
 * GitHub Actions independent QA for the Enterprise Modular draft.
 *
 * Run from a local checkout with Node.js 22+, after npm ci:
 *   node scripts/enterprise-modular-offline-check.mjs
 *
 * Never accesses Supabase, Stripe, Vercel or any network endpoint. It does
 * not merge, provision entitlements, execute migrations or deploy.
 */
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const tests=[
 'enterprise-modular-pricing-proposal.test.mjs',
 'enterprise-feature-mapping-proposal.test.mjs',
 'enterprise-seat-policy-proposal.test.mjs',
 'enterprise-stripe-test-proposal.test.mjs',
 'enterprise-modular-live-stripe-preflight.test.mjs',
 'enterprise-live-payment-pipeline.test.mjs',
 'enterprise-live-license-fulfillment.test.mjs',
 'enterprise-live-sku-certification.test.mjs',
 'enterprise-live-monthly-billing.test.mjs',
 'enterprise-live-storefront-gate.test.mjs',
 'enterprise-base-free-upgrade-40-live.test.mjs',
 'enterprise-qa-test-price-provisioning.test.mjs',
 'enterprise-qa-test-price-provisioning-runtime.test.mjs',
 'enterprise-modular-portal-static.test.mjs',
 'enterprise-quote-lifecycle-proposal.test.mjs',
 'enterprise-quote-schema-draft.test.mjs',
 'enterprise-quote-preview-api-static.test.mjs',
 'enterprise-quote-persistence-guards.test.mjs',
 'enterprise-owner-quote-review-static.test.mjs',
 'enterprise-quote-owner-actions-static.test.mjs',
 'enterprise-modular-preview-gate.test.mjs',
 'enterprise-customer-quote-flow.test.mjs',
 'enterprise-stripe-test-checkout-guards.test.mjs',
 'enterprise-test-webhook-guards.test.mjs',
 'enterprise-test-webhook-signatures.test.mjs',
 'enterprise-test-owner-evidence-guards.test.mjs',
 'enterprise-modular-commercial-lifecycle.test.mjs',
 'enterprise-modular-renewal-review.test.mjs',
 'enterprise-modular-contract-reconciliation.test.mjs',
 'enterprise-modular-test-seat-preview.test.mjs',
 'enterprise-modular-seat-amendment-readiness.test.mjs',
 'enterprise-modular-qa-seat-request-workflow.test.mjs',
 'enterprise-modular-qa-seat-settlement-review.test.mjs',
 'enterprise-modular-qa-seat-amendment-webhook.test.mjs',
 'enterprise-modular-qa-seat-test-execution.test.mjs',
 'enterprise-modular-qa-seat-proration-ceiling.test.mjs',
 'enterprise-modular-qa-seat-fixture-readiness.test.mjs',
 'enterprise-modular-qa-post-amendment-renewal.test.mjs',
 'enterprise-modular-qa-post-amendment-renewal-webhook.test.mjs',
 'enterprise-modular-qa-stripe-invoice-collection.test.mjs',
 'enterprise-modular-qa-test-lifecycle-certification.test.mjs',
 'enterprise-modular-qa-test-clock-subscription-inventory.test.mjs',
 'enterprise-modular-qa-seat-decrease-boundary.test.mjs',
 'enterprise-modular-qa-multi-seat-chain.test.mjs',
 'enterprise-modular-qa-v2-reservation.test.mjs',
 'enterprise-modular-qa-v2-submit-review.test.mjs',
 'enterprise-modular-qa-v2-authenticated-routes.test.mjs',
 'enterprise-modular-qa-v2-invoice-lifecycle.test.mjs',
 'enterprise-modular-qa-v2-execution-webhook-static.test.mjs',
 'enterprise-modular-test-paid-terms.test.mjs',
 'enterprise-modular-qa-paid-activation.test.mjs',
 'enterprise-modular-qa-integration.test.mjs',
];
const files=tests.map(name=>path.join('tests',name));
for(const file of files){
 if(!existsSync(path.join(root,file))){
  console.error('MISSING_TEST:',file);
  process.exit(2);
 }
}
if(Number(process.versions.node.split('.')[0])<22){
 console.error('NODE_22_REQUIRED');
 process.exit(2);
}
console.log('Garciloga Enterprise Modular - offline QA',tests.length,'test files');
const unit=spawnSync(process.execPath,['--experimental-strip-types','--test',...files],{
 cwd:root,stdio:'inherit',env:{...process.env,NODE_ENV:'test'},shell:false
});
if(unit.error||unit.status!==0){
 console.error('UNIT_TESTS_FAILED_OR_NOT_RUN',unit.error?.message??unit.status);
 process.exit(1);
}

const tscPath=path.join(root,'node_modules','typescript','bin','tsc');
if(!existsSync(tscPath)){
 console.error('TYPECHECK_NOT_RUN: install pinned dependencies with npm ci; do not certify build');
 process.exit(2);
}
const types=spawnSync(process.execPath,['--max-old-space-size=4096',tscPath,'--noEmit'],{
 cwd:root,stdio:'inherit',shell:false
});
if(types.error||types.status!==0){
 console.error('TYPECHECK_FAILED_OR_NOT_RUN',types.error?.message??types.status);
 process.exit(1);
}
console.log('PASS: unit and TypeScript checks only. Not a build, E2E, migration, security sign-off or deployment.');
