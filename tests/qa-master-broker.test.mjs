import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../app/api/qa-master/fixtures/route.ts',import.meta.url),'utf8');
const runner=readFileSync(new URL('../scripts/qa-master-browser-smoke.mjs',import.meta.url),'utf8');

test('remote fixture broker is QA-only, branch-scoped and secret-gated',()=>{
 for(const marker of [
  'process.env.VERCEL_ENV!=="preview"',
  'process.env.VERCEL_GIT_COMMIT_REF!==BRANCH',
  'process.env.CODEZERO_ENVIRONMENT!=="sandbox"',
  'process.env.GARCILOGA_QA_MASTER_ATTEST!=="1"',
  'process.env.GARCILOGA_QA_AUTONOMOUS_FIXTURES!=="1"',
  'process.env.CODEZERO_SANDBOX_PROJECT_REF!==QA_REF',
  'process.env.NEXT_PUBLIC_SUPABASE_URL!==QA_URL',
  'process.env.GARCILOGA_QA_FIXTURE_AGENT_KEY',
  'timingSafeEqual',
  'admin.auth.admin.listUsers',
  'provisionFixture(admin',
  'cleanupFixture(admin',
  'validateManifest(fixture)',
  'createHmac("sha256"',
  'return hidden()'
 ])assert.ok(route.includes(marker),marker);
 assert.doesNotMatch(route,/STRIPE_SECRET_KEY|kwfzhpapvpdatdfwhouf|garciloga\.com\/api|console\.log\(.*password/);
});
test('only server authorizes create and HMAC-signed cleanup of temporary QA fixtures',()=>{
 assert.match(route,/body\.action==="create"/);
 assert.match(route,/body\.action==="cleanup"/);
 assert.match(route,/age>3600000/);
 assert.match(route,/proof\(context\.agentKey,fixture\)/);
 assert.match(route,/equalsSecret\(body\.proof,expected\)/);
 assert.match(route,/headers=\{"Cache-Control":"private, no-store"\}/);
});
test('remote runner cannot bypass QA attestation, does not need admin key and always cleans up',()=>{
 for(const marker of [
  "verifyServerAttestation(target,targetSha",
  'runnerSha!==targetSha',
  'GARCILOGA_QA_FIXTURE_AGENT_KEY',
  'GARCILOGA_QA_BROWSER_SHARE_TOKEN',
  "brokerRequest('create')",
  "brokerRequest('cleanup',{fixture,proof:fixtureProof})",
  'result.certified=false',
  "result.teardown=cleanup.ok?'PASS':'FAIL'"
 ])assert.ok(runner.includes(marker),marker);
});
