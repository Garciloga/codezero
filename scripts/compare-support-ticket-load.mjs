import assert from 'node:assert/strict';
import {supportTicketLoadFixture} from '../tests/helpers/support-ticket-load-fixture.mjs';
const[listFile,detailFile]=process.argv.slice(2);
if(!detailFile)throw Error('Usage: node scripts/compare-support-ticket-load.mjs <baseline-list.tsx> <baseline-detail.tsx>');
const scenarios=[{kind:'list'},{kind:'list',errorSource:'profiles'},{kind:'list',errorSource:'tickets'},
  {kind:'detail'},{kind:'detail',sandbox:true,locale:'en'},{kind:'detail',status:'closed'},
  ...['profiles','snapshot','support_ticket_messages','support_ticket_events'].map(errorSource=>({kind:'detail',sandbox:true,errorSource}))];
for(const options of scenarios){
  const before=supportTicketLoadFixture({...options,file:options.kind==='list'?listFile:detailFile}),after=supportTicketLoadFixture(options);
  const search={q:'Own initial query',created:'image',reply:'error',state:'stale'};
  assert.equal(await after.render(search),await before.render(search));
  const queries=x=>x.calls.map(({url})=>url.toString()).sort();assert.deepEqual(queries(after),queries(before));
  assert.deepEqual(after.childProps,before.childProps);assert.equal(after.stats.auth,before.stats.auth);assert.equal(after.stats.uuids,before.stats.uuids);
  console.log(JSON.stringify({options,queriesBefore:before.calls.length,queriesAfter:after.calls.length,
    localeReads:after.localeCalls.length,roundsBefore:before.stats.rounds,roundsAfter:after.stats.rounds,
    sameHTML:true,sameQueries:true,sameChildProps:true,scope:'actual pages/SDK; mocked auth, locale helper, UUID and HTTP; not production latency'}));
}
