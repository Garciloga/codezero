import assert from 'node:assert/strict';
import {overtimeInboxFixture} from '../tests/helpers/overtime-inbox-fixture.mjs';
const[file]=process.argv.slice(2);if(!file)throw Error('Usage: node scripts/compare-overtime-inbox-gate.mjs <baseline.tsx>');
const before=overtimeInboxFixture({file}),after=overtimeInboxFixture();assert.equal(after.html(),before.html());
const b=before.buttons()[0],a=after.buttons()[0];const bp=[b.props.onClick(),b.props.onClick()],ap=[a.props.onClick(),a.props.onClick()];
assert.equal(before.posts.length,2);assert.equal(after.posts.length,1);assert.equal(after.html(),before.html());
const payload=x=>{const{idempotencyKey,...rest}=x.posts[0].body;return rest;};assert.deepEqual(payload(after),payload(before));
for(let i=0;i<2;i++)before.resolve(i,{ok:false,code:'NETWORK'});after.resolve(0,{ok:false,code:'NETWORK'});
await Promise.all([...bp,...ap]);assert.equal(after.html(),before.html());
console.log(JSON.stringify({activations:2,postsBefore:2,postsAfter:1,sameInitialPendingErrorHTML:true,sameBusinessPayload:true,
 excludedFromPayloadComparison:'random UUID',scope:'component unit harness with mocked hooks/API; not browser or production timing'}));
