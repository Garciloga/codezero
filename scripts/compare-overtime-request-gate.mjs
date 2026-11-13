import assert from 'node:assert/strict';
import {overtimeRequestFixture} from '../tests/helpers/overtime-request-fixture.mjs';
const[file]=process.argv.slice(2);if(!file)throw Error('Usage: node scripts/compare-overtime-request-gate.mjs <baseline.tsx>');
const before=overtimeRequestFixture(file),after=overtimeRequestFixture();
before.change('textarea','Synthetic overtime reason');after.change('textarea','Synthetic overtime reason');
assert.equal(after.html(),before.html());
const event={preventDefault(){}};
const b=before.handler(),a=after.handler();
const bp=[b(event),b(event)],ap=[a(event),a(event)];
assert.equal(after.html(),before.html());assert.equal(before.posts.length,2);assert.equal(after.posts.length,1);
const payload=x=>{const {idempotencyKey,...rest}=x.posts[0].body;return rest;};assert.deepEqual(payload(after),payload(before));
for(let i=0;i<2;i++)before.resolve(i,{ok:false,code:'NETWORK'});after.resolve(0,{ok:false,code:'NETWORK'});
await Promise.all([...bp,...ap]);assert.equal(after.html(),before.html());
console.log(JSON.stringify({activations:2,postsBefore:2,postsAfter:1,sameInitialPendingErrorHTML:true,
 sameBusinessPayload:true,excludedFromPayloadComparison:'per-submission random idempotencyKey',scope:'unit hook scheduling and mocked postJson; no browser or production metrics'}));
