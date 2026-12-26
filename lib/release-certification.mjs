/** Local evidence is not production acceptance. Missing/skipped results never pass. */
export const RELEASE_CHECKS = [
  { id: 'unit', args: ['--test', '--test-concurrency=2', 'tests/*.test.mjs'] },
  { id: 'types', args: ['node_modules/typescript/bin/tsc', '--noEmit'] },
  { id: 'tenants', args: ['scripts/company-teams-db-check.mjs'], env: { CODEZERO_OWNER_SEATS_CHECK: '1' } },
  { id: 'workspace', args: ['scripts/workspace-db-check.mjs'] },
  { id: 'finance', args: ['scripts/finance-complete-db-check.mjs'] },
  { id: 'finops', args: ['scripts/finance-finops-db-check.mjs'] },
  { id: 'renewals', args: ['scripts/support-block-db-check.mjs'] },
  { id: 'bi', args: ['scripts/bi-db-concurrency-check.mjs'], env: { BI_PG_DSN: 'postgresql://release:release@127.0.0.1:5496/release_certification' } },
  { id: 'mobility', args: ['scripts/people-development-db-check.mjs'] },
  { id: 'integrations', args: ['scripts/integrations-notifications-db-check.mjs'] },
  { id: 'learning', args: ['scripts/learning-flow-route-check.mjs'] },
  { id: 'brand', args: ['scripts/brand-audit.mjs'] },
  { id: 'translations', args: ['scripts/localization-audit.mjs'] },
  { id: 'build', args: ['node_modules/next/dist/bin/next', 'build'] },
  { id: 'e2e', args: ['node_modules/@playwright/test/cli.js', 'test', '--config=playwright.release.config.mjs'] },
];
export const EXTERNAL_ACCEPTANCE = [
  { id: 'usd', reason: 'USD monthly checkout and seats implemented at fixed 19.60 MXN/USD. Configure Stripe prices, activation flag and isolated Stripe acceptance before enabling.' },
  { id: 'fiscal', reason: 'Fiscal provider, stamping and accounting acceptance pending; local CFDI parsing is not fiscal integration.' },
  { id: 'stripe', reason: 'Live-provider test-mode checkout, signed webhooks, cancellation and renewal acceptance pending.' },
  { id: 'ios', reason: 'Xcode build, XCTest, signing, physical device and distribution acceptance pending.' },
  { id: 'android-physical', reason: 'Physical Android acceptance (A01–A15) requires an all-passed record in docs/qa/android-physical/; emulated Pixel 7 runs do not count.' },
  { id: 'production-auth', reason: 'E2E runs use synthetic Auth/PostgREST personas; a real authenticated session on the deployed SHA is still required.' },
];
/** Physical Android rows from scripts/android-physical-evidence.mjs; accepted only when a valid all-passed record exists. */
export function androidPhysicalStatus(rows = []) {
  if (rows.some(row => !row.valid)) return 'invalid';
  return rows.some(row => row.accepted) ? 'accepted' : rows.length ? 'incomplete' : 'pending';
}
export function certification(results, androidRows = [], run = {}) {
  const android = androidPhysicalStatus(androidRows);
  const blocked = RELEASE_CHECKS.filter(check => {
    const matches = results.filter(row => row.id === check.id);
    return matches.length !== 1 || matches[0].status !== 'passed';
  }).map(check => check.id);
  return {
    // Individual checks are provisional until the runner verifies the final source.
    // A missing lifecycle record must fail closed, including interrupted runs.
    localStatus: blocked.length || run.finished !== true || run.sourceStable !== true ? 'blocked' : 'passed',
    runStatus: run.finished !== true ? 'incomplete' : run.sourceStable !== true ? 'source-unverified' : 'complete',
    blocked,
    productionStatus: 'pending-external-acceptance',
    androidPhysical: android,
    externalAcceptance: EXTERNAL_ACCEPTANCE.filter(item => item.id !== 'android-physical' || android !== 'accepted'),
    // Only a later, explicitly authorized deployment workflow can release.
    deploymentAuthorized: false,
  };
}

