import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isOwnedCandidateDocumentPath} from '../lib/talent/candidate/private-document-policy.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const user='22222222-2222-4222-8222-222222222222';
const otherOrg='33333333-3333-4333-8333-333333333333';
const otherUser='44444444-4444-4444-8444-444444444444';
const file='55555555-5555-4555-8555-555555555555';

test('only private CV paths from the verified organization and account are accepted',()=>{
 assert.equal(isOwnedCandidateDocumentPath(`${org}/${user}/${file}.pdf`,org,user),true);
 for(const invalid of [
  `${otherOrg}/${user}/${file}.pdf`,
  `${org}/${otherUser}/${file}.pdf`,
  `${org}/${user}/../${file}.pdf`,
  `${org}/${user}/${file}.PDF/extra`,
  `${org}/${user}/${file}.exe`,
  `${org}/${user}/${file}.pdf?token=1`,
  `/${org}/${user}/${file}.pdf`,
  'https://example.com/private.pdf',null,''
 ]) assert.equal(isOwnedCandidateDocumentPath(invalid,org,user),false,String(invalid));
});

test('candidate route verifies file ownership on download, deletion and submission',()=>{
 const route=read('app/api/talent/candidate/[organizationId]/route.ts');
 assert.equal((route.match(/isOwnedCandidateDocumentPath\(/g)||[]).length,3);
 assert.match(route,/\.eq\("organization_id", ctx\.organizationId\)/);
 assert.match(route,/\.eq\("candidate_id", ctx\.profile\.candidate_id\)/);
 assert.match(route,/\.from\("talent_candidate_documents"\)/);
 assert.match(route,/\.from\(CANDIDATE_BUCKET\)/);
 assert.doesNotMatch(route,/createSignedUrl|getPublicUrl/);
});

test('Talent On Demand requires invitation, verified user and matching employer account',()=>{
 const route=read('app/api/talent/on-demand/evaluations/candidate/route.ts');
 assert.match(route,/if\(!user\?\.email\|\|!user\.email_confirmed_at\)/);
 assert.match(route,/userHash!==invite\.data\.email_hash/);
 assert.match(route,/\.eq\('id',request\.data\.account_id\)\.eq\('owner_user_id',invite\.data\.owner_user_id\)/);
 assert.match(route,/prompt:canReadExercise\?/);
 assert.match(route,/rubric:canReadExercise\?/);
 assert.match(route,/const canReadExercise=ctx\.ready&&consentValid/);
 assert.doesNotMatch(route,/const canReadExercise=canAccept/);
 assert.match(route,/status:'revoked'/);
});

test('absence notes are fetched for current user only unless verified owner',()=>{
 const source=read('lib/free-time-server.ts');
 assert.match(source,/\.eq\('organization_id',orgId\)/);
 assert.match(source,/const leaveQ=\(isOwner\?scopedLeave:scopedLeave\.eq\('user_id',session\.user\.id\)\)/);
 assert.match(source,/if\(!authorized\)return null/);
});
