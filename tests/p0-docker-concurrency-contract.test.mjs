import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../scripts/p0-docker-concurrency-check.mjs',import.meta.url),'utf8');
const p=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));

test('bootstrap waits for final TCP server rather than temporary initialization socket',()=>{
 assert.match(source,/pg_isready','-h','127\.0\.0\.1','-U'/);
});
test('Docker bootstrap exposes no PG ports or network and creates unique throwaway container',()=>{
 assert.match(source,/--network','none'/);
 assert.match(source,/--rm','--pull=missing'/);
 assert.match(source,/garciloga-p0-qa-/);
 assert.match(source,/garciloga_p0_disposable_/);
 assert.match(source,/randomBytes\(24\)/);
 assert.doesNotMatch(source,/['"]-p['"]|['"]--publish['"]/);
});
test('only locally configured Docker contexts are accepted',()=>{
 assert.match(source,/BLOCKED_REMOTE_DOCKER_CONTEXT/);
 assert.match(source,/BLOCKED_DOCKER_ENV_OVERRIDE/);
 assert.ok(source.includes('unix:')&&source.includes('npipe:'));
 assert.match(source,/image!=='postgres:17-alpine'/);
});
test('twenty independent exec processes contend and capacity invariants must hold',()=>{
 assert.match(source,/Array\.from\(\{length:20\}/);
 assert.match(source,/Promise\.all\(attempts\)/);
 assert.match(source,/docker\(\['exec','-i',name,'psql'/);
 assert.match(source,/result\.accepted!==1\|\|result\.rejectedCapacity!==19/);
 assert.match(source,/result\.rowsReserved!==1\|\|result\.pastRedemptions!==0/);
});
test('cleanup verifies owned label before deleting temporary container',()=>{
 assert.match(source,/DOCKER_OWNERSHIP_MISMATCH/);
 assert.match(source,/garciloga\.p0\.temporary/);
 assert.match(source,/await requireOK\('Stop and remove disposable container'/);
 assert.match(source,/result\.cleanup='REMOVED'/);
 assert.match(source,/result\.cleanup='FAILED'/);
});
test('one-command package task is registered without API or Stripe dependencies',()=>{
 assert.equal(p.scripts['test:p0:concurrency:docker'],
  'node scripts/p0-docker-concurrency-check.mjs');
 assert.doesNotMatch(source,/sk_live_|supabase\.co|stripe\.com/);
 assert.match(source,/arrivalEligible:false/);
});
