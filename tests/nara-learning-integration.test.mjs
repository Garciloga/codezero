import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Nara learning modules are offline and cannot publish or mutate accounts',()=>{
 for(const name of ['knowledge','lab','cases']){
   const src=read('lib/nara-learning-'+name+'.mjs');
   assert.doesNotMatch(src,/\bfetch\s*\(|\bcreateAdminSupabase\b|\bservice_role\b|\bstripe\b|OPENAI_API_KEY/);
 }
 assert.match(read('lib/nara-learning-knowledge.mjs'),/pending_review/);
 assert.match(read('lib/nara-learning-cases.mjs'),/pending_independent_editorial_review/);
 assert.match(read('lib/nara-learning-lab.mjs'),/mayOpenTicketAutomatically:false/);
});
test('Learning remains outside customer support answer and ticket API paths',()=>{
 const help=read('app/help/page.tsx');
 const assistant=read('app/components/nara-assistant.tsx');
 const ticketApi=read('app/api/support/tickets/route.ts');
 for(const file of [help,assistant,ticketApi]){
  assert.doesNotMatch(file,/nara-learning-(knowledge|lab|cases)/);
 }
 assert.match(assistant,/career&&<nav/);
 assert.match(assistant,/NARA_TICKET_DRAFT_FRAGMENT/);
});
test('All learning QA is included in the existing prebuild gate',()=>{
 const pkg=JSON.parse(read('package.json'));
 for(const path of [
  'tests/nara-learning-knowledge.test.mjs','tests/nara-learning-lab.test.mjs',
  'tests/nara-learning-cases.test.mjs','tests/nara-learning-integration.test.mjs',
  'tests/nara-draft-consumer.test.mjs'
 ])assert.ok(pkg.scripts['test:nara'].includes(path),path);
 assert.match(pkg.scripts.prebuild,/npm run test:nara/);
});

test('Source integrity cannot be confused with editorial approval',()=>{
 const guard=read('lib/nara-learning-evidence.mjs');
 assert.match(guard,/git-blob-integrity-only/);
 assert.match(guard,/mayPublish:false/);
 assert.match(guard,/createNaraKnowledgeProposal/);
 assert.match(read('package.json'),/tests\/nara-learning-evidence\.test\.mjs/);
});
