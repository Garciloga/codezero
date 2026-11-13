import assert from 'node:assert/strict';
import {presenceInboxFixture,flushPresence} from '../tests/helpers/presence-inbox-action-fixture.mjs';
const[file]=process.argv.slice(2);if(!file)throw Error('Usage: node scripts/compare-presence-inbox-gate.mjs <baseline.tsx>');
async function run(options){const x=await presenceInboxFixture(options);try{
 const initial=x.html(),button=x.buttons()[0];button.props.onClick();button.props.onClick();const pending=x.html();
 const count=x.posts.length;for(let i=0;i<count;i++)x.resolve(i,{error:'SYNTHETIC_FAILURE'},409);await flushPresence();
 return{initial,pending,error:x.html(),posts:x.posts,reads:x.reads};
}finally{x.dispose();}}
const before=await run({file}),after=await run({});
for(const key of ['initial','pending','error','reads'])assert.deepEqual(after[key],before[key]);
assert.equal(before.posts.length,2);assert.equal(after.posts.length,1);assert.deepEqual(after.posts[0],before.posts[0]);
console.log(JSON.stringify({activations:2,postsBefore:2,postsAfter:1,sameInitialPendingErrorHTML:true,sameRequest:true,sameReads:true,scope:'unit hook/HTTP mocks; not browser or production latency'}));
