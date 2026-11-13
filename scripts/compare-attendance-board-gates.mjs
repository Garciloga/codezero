import assert from 'node:assert/strict';
import {boardActionFixture,boardKinds} from '../tests/helpers/attendance-board-action-fixture.mjs';
const[file]=process.argv.slice(2);if(!file)throw Error('Usage: node scripts/compare-attendance-board-gates.mjs <baseline.tsx>');
const old=globalThis.window;globalThis.window={confirm:()=>true,prompt:()=> 'Synthetic reason'};
try{
 for(const kind of boardKinds){
  const before=boardActionFixture(kind,{file}),after=boardActionFixture(kind);before.prepare();after.prepare();assert.equal(after.html(),before.html());
  const b=before.handler(),a=after.handler(),bp=[b(),b()],ap=[a(),a()];
  assert.equal(before.calls.length,2);assert.equal(after.calls.length,1);assert.equal(after.html(),before.html());assert.deepEqual(after.calls[0],before.calls[0]);
  before.resolve(0,before.failure());before.resolve(1,before.failure());after.resolve(0,after.failure());await Promise.all([...bp,...ap]);
  assert.equal(after.html(),before.html());console.log(JSON.stringify({kind,activations:2,requestsBefore:2,requestsAfter:1,sameInitialPendingErrorHTML:true,samePayload:true,scope:'unit hooks/API/action mocks; no browser or production timing'}));
 }
}finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
