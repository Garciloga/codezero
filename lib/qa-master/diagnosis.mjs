/**
 * Nara QA · failure diagnosis (Event D). Classifies sanitized test output into
 * the lab taxonomy, separates application / test / infrastructure defects and
 * proposes a concrete next action. Never auto-merges; proposals only.
 */
export const CATEGORIES=Object.freeze(['FUNCTIONAL','UI_UX','AUTH','RLS_SECURITY','DATABASE','API','PAYMENTS_TEST',
 'MOBILE','PERFORMANCE','INFRASTRUCTURE','ENVIRONMENT','TEST_DEFECT']);
// Order matters: the first rule that matches wins.
const RULES=[
 ['INFRASTRUCTURE','INFRA',/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|spawn .* ENOENT|browserType\.launch|Executable doesn't exist|CHROMIUM_NOT_INSTALLED|no space left/i,
  'Runner or browser runtime unavailable: verify the QA image/runner; the run must stay BLOCKED, never PASS.'],
 ['ENVIRONMENT','INFRA',/QA_PREVIEW_|ROLE_SESSIONS_REQUIRED|QA_ORGANIZATION_FIXTURE|missing (?:env|secret)|is not defined in env|SUPABASE_SECRET_KEY/i,
  'QA environment incomplete: provide the named QA-only variable/fixture; do not point at production.'],
 ['RLS_SECURITY','APP',/row[- ]level security|\bRLS\b|42501|permission denied for|cross[- ]tenant|outsider.*(?:allowed|visible)|leak/i,
  'Possible isolation defect: reproduce with the outsider persona and review the policy on the affected table. Security fixes need human review.'],
 ['AUTH','APP',/\b401\b|unauthori[sz]ed|invalid (?:jwt|token|login)|session (?:expired|missing)|redirect.*login/i,
  'Authentication path failed: check session handling and middleware for the affected route.'],
 ['PAYMENTS_TEST','APP',/stripe|checkout|subscription|invoice\.paid|price_/i,
  'Billing flow mismatch: reproduce in Stripe Test Mode only; billing changes need human review.'],
 ['DATABASE','APP',/relation .* does not exist|column .* does not exist|violates (?:foreign key|unique|not-null|check)|PGRST\d+|migration/i,
  'Schema/data mismatch: compare migrations with the code path; never apply irreversible migrations automatically.'],
 ['API','APP',/\b(?:400|404|405|409|422|500|502|503)\b.*(?:api|route|status)|Response status|fetch failed|api\//i,
  'API contract broke: diff the handler response against the test contract.'],
 ['MOBILE','APP',/android|apk|viewport|capacitor|touch/i,'Mobile-specific failure: reproduce in mobile web; device-only checks stay BLOCKED without hardware.'],
 ['PERFORMANCE','APP',/timed? ?out after|exceeded timeout|slow|budget/i,'Performance budget exceeded: profile the affected path before raising limits.'],
 ['UI_UX','APP',/locator|getByRole|toBeVisible|selector|aria|contrast|overflow|layout/i,'UI element/state mismatch: compare the rendered page against the expected state.'],
 ['TEST_DEFECT','TEST',/SyntaxError|Cannot find module|ERR_MODULE_NOT_FOUND|is not a function|ReferenceError|TypeError: Cannot read/i,
  'The test or its imports are broken: fix the test harness; do not weaken assertions.'],
 ['FUNCTIONAL','APP',/AssertionError|Expected values|deepStrictEqual|strictEqual|not ok/i,'Behaviour differs from the asserted contract: inspect the diff of the impacted source.']
];
const SECRET=/(?:eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+|sk_(?:live|test)_\w+|(?:password|token|secret|cookie|authorization)\s*[:=]\s*\S+|sb_secret_\w+)/gi;
export const sanitize=text=>String(text??'').replace(SECRET,'[REDACTED]').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[EMAIL]');

export function diagnose({test,output,module=null,sha=null,environment='ci'}){
 const clean=sanitize(output);
 const failingLines=clean.split('\n').filter(l=>/^\s*not ok|Error:|error:/.test(l)).join('\n');
 // Failing case names are the strongest signal; fall back to the whole sanitized log.
 const rule=RULES.find(([, ,rx])=>rx.test(failingLines)&&!/^(?:FUNCTIONAL|UI_UX)$/.test(RULES.find(([, ,r])=>r===rx)[0]))
  ??RULES.find(([, ,rx])=>rx.test(clean))??['FUNCTIONAL','APP',null,'Unclassified failure: reproduce locally and inspect output.'];
 const [category,layer,,proposal]=rule;
 const failing=[...clean.matchAll(/^not ok \d+ - (.+)$/gm)].map(m=>m[1]).slice(0,10);
 const location=clean.match(/(?:file:\/\/\S*?)?((?:lib|app|scripts|tests)\/[\w./\[\]()-]+\.m?[jt]sx?):(\d+)/);
 return {category,layer,defectOf:layer==='INFRA'?'infrastructure':layer==='TEST'?'test':'application',
  test,module,sha,environment,failingCases:failing,
  probableLocation:location?location[1]+':'+location[2]:null,
  proposal,
  autoFixAllowed:layer!=='INFRA'&&!['RLS_SECURITY','AUTH','PAYMENTS_TEST','DATABASE'].includes(category),
  excerpt:clean.split('\n').filter(l=>/not ok|Error|expected|actual|at .*:\d+/i.test(l)).slice(0,12).join('\n').slice(0,1500)};
}
