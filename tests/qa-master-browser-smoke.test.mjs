import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const src=readFileSync(new URL('../scripts/qa-master-browser-smoke.mjs',import.meta.url),'utf8');
const url=new URL('../scripts/qa-master-browser-smoke.mjs',import.meta.url);
const runnerPath=fileURLToPath(url); // URL.pathname is not a Windows filesystem path
test('the protected runner is inert in ordinary builds and production',()=>{
 const r=spawnSync(process.execPath,[runnerPath],{encoding:'utf8',timeout:10000,env:{
  PATH:process.env.PATH??'',VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production',
  NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'
 }});
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/SKIPPED/);
 assert.doesNotMatch(r.stdout,/@example.invalid|sb_secret_/);
});
test('the real browser flow rejects cross-origin writes and requires two independently attested SHAs',()=>{
 for(const expected of [
  "env.VERCEL_ENV==='preview'","env.VERCEL_GIT_COMMIT_REF===branch",
  "env.CODEZERO_ENVIRONMENT==='sandbox'","env.NEXT_PUBLIC_SUPABASE_URL===QA_URL",
  "runnerSha!==targetSha","validatedQAPreview","verifyServerAttestation",
  "admin.auth.admin.listUsers","provisionFixture(admin","cleanupFixture(admin",
  "['/api/auth/login','/api/auth/signout']","url.origin!==target.origin",
  "person('owner')","person('outsider')","person('manager')",
  "'company-isolation-ui'","'login-ui'","'logout-ui'",
  "result.certified=false","result.teardown=cleanup.ok?'PASS':'FAIL'"
 ])assert.ok(src.includes(expected),expected);
 assert.doesNotMatch(src,/https:\/\/garciloga\.com|STRIPE_SECRET_KEY|SUPABASE_SECRET_KEY\s*=\s*["']/);
});
test('script parses without contacting protected Preview',()=>{
 const r=spawnSync(process.execPath,['--check',runnerPath],{encoding:'utf8',timeout:7000});
 assert.equal(r.status,0,r.stderr);
});

test('dedicated browser CI runs only from QA branch with opt-in commit, uses least privilege and publishes no sessions',()=>{
 const y=readFileSync(new URL('../.github/workflows/nara-qa-master-browser.yml',import.meta.url),'utf8');
 for(const marker of [
  'workflow_dispatch:',
  'push:',
  'branches: [feat/nara-qa-master-modular-certification-20261031]',
  "github.ref == 'refs/heads/feat/nara-qa-master-modular-certification-20261031'",
  "github.event_name == 'push'",
  "contains(github.event.head_commit.message, '[nara-qa-e2e]')",
  'environment:',
  'name: qa-master',
  'permissions:',
  'contents: read',
  'GARCILOGA_QA_SERVICE_ROLE_KEY',
  'GARCILOGA_QA_PUBLISHABLE_KEY',
  'GARCILOGA_QA_BROWSER_SHARE_TOKEN',
  'npx playwright install --with-deps chromium',
  'scripts/qa-master-browser-smoke.mjs',
  'reports/qa-master/browser-evidence.json',
  'persist-credentials: false'
 ])assert.ok(y.includes(marker),marker);
 assert.match(y,/actions\/checkout@[0-9a-f]{40}/);
 assert.match(y,/actions\/setup-node@[0-9a-f]{40}/);
 assert.match(y,/actions\/upload-artifact@[0-9a-f]{40}/);
 assert.doesNotMatch(y,/pull_request_target:|types: \[labeled\]|secrets\.STRIPE_SECRET_KEY|garciloga\.com\/api|traces?\.zip|storageState\(/);
});

test('browser login failures report only sanitized role, step and status; teardown waits for completed attempts',()=>{
 assert.match(src,/NARA_QA_LOGIN_DIAGNOSTIC role=/);
 assert.match(src,/BROWSER_INTERACTION_FAILURE/);
 assert.match(src,/LOGIN_HTTP_/);
 assert.match(src,/for\(const role of \['learner','manager','owner','outsider'\]\)people\.push\(await loggedIn\(role\)\)/);
 assert.doesNotMatch(src,/Promise\.all\(\['learner','manager','owner','outsider'\]\.map\(loggedIn\)\)/);
 assert.match(src,/await cleanupFixture\(admin,fixture\)/);
 assert.doesNotMatch(src,/console\.(warn|log)\([^\n]*(?:account\.email|account\.password|e\.message)/);
});

test('browser waits for client hydration and reports bounded login POST failure codes',()=>{
 for(const marker of [
  "stage='CLIENT_HYDRATION'",
  "key.startsWith('__reactProps')",
  "stage='LOGIN_RESPONSE'",
  "LOGIN_POST_NOT_SENT",
  "LOGIN_POST_NETWORK_FAILED",
  "LOGIN_POST_NO_RESPONSE",
  "CLIENT_HYDRATION_TIMEOUT"
 ])assert.ok(src.includes(marker),marker);
 assert.match(src,/fileURLToPath|CLIENT_HYDRATION_TIMEOUT/);
});

test('logout redirects to current request origin, never a stale deployment alias',()=>{
 const code=readFileSync(new URL('../app/api/auth/signout/route.ts',import.meta.url),'utf8');
 assert.ok(code.includes('new URL("/login", req.url)'));
 assert.ok(code.includes('isTrustedBrowserRequest(req)'));
 assert.ok(!code.includes('process.env.NEXT_PUBLIC_APP_URL ?? req.url'));
});
test('logout E2E captures only safe failure classifications and checks both sessions',()=>{
 for(const token of [
  "NARA_QA_LOGOUT_DIAGNOSTIC",
  "SIGNOUT_FOREIGN_REDIRECT",
  "SIGNED_OUT_SESSION_STILL_ACTIVE",
  "OTHER_SESSION_INVALIDATED",
  "learner.page.waitForResponse",
  "r.request().method()==='POST'",
  "previous.path==='/login'",
  "separate.path==='/admin'"
 ]) assert.ok(src.includes(token),token);
});

test('profile logout ignores mobile and desktop shell forms and waits for client hydration',()=>{
 for(const marker of [
  "main.profile-page form[action=\"/api/auth/signout\"]",
  "PROFILE_SIGNOUT_FORM_MISSING",
  "PROFILE_SIGNOUT_BUTTON_MISSING",
  "logoutStage='WAIT_SIGNOUT_HYDRATION'",
  "key.startsWith('__reactProps')",
  "typeof btn[key]?.onClick==='function'",
  "SIGNOUT_HYDRATION_TIMEOUT",
  "SIGNOUT_CONFIRMATION_NOT_VISIBLE",
  "form.getByRole('button',{name:'Sí, salir'}).waitFor"
 ])assert.ok(src.includes(marker),marker);
 assert.doesNotMatch(src,/locator\('form\[action="\/api\/auth\/signout"\]'\)\.first\(\)/);
 const profile=readFileSync(new URL('../app/profile/page.tsx',import.meta.url),'utf8');
 const shell=readFileSync(new URL('../app/components/vivo-shell.tsx',import.meta.url),'utf8');
 assert.match(profile,/className="wrap profile-page"/);
 assert.match(profile,/<SignOutButton placement="profile"\/>/);
 assert.match(shell,/<SignOutButton placement="mobile"\/>/);
 assert.match(shell,/<SignOutButton placement="desktop"\/>/);
});

// Do not collapse the three actionable POST diagnostics into generic browser failures.
test('login summary retains safe POST and hydration failure codes',()=>{
 assert.match(src,/POST_\(\?:NOT_SENT\|NETWORK_FAILED\|NO_RESPONSE\)/);
 assert.match(src,/CLIENT_HYDRATION_TIMEOUT\|PROFILE_REDIRECT/);
 assert.match(src,/LOGIN_POST_NOT_SENT/);
});
