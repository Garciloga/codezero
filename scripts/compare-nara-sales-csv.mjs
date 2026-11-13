import assert from 'node:assert/strict';
import {naraSalesCsvFixture} from '../tests/helpers/nara-sales-csv-fixture.mjs';
const file=process.argv[2];if(!file)throw Error('Usage: node scripts/compare-nara-sales-csv.mjs <baseline-route.ts>');
async function run(options,file){const x=naraSalesCsvFixture({...options,file});try{const r=await x.read();return{status:r.status,body:await r.text(),
  headers:[...r.headers],queries:x.requests.length,rows:x.transferred.reduce((n,p)=>n+p.rows,0),metadataEntries:x.stats.metadataEntries};}finally{x.dispose();}}
for(const options of[{entries:12,apiCap:500},{entries:1000,apiCap:500},{entries:1201,apiCap:100},{entries:10000,apiCap:500}]){
  const before=await run(options,file),after=await run(options);
  assert.equal(before.status,after.status);assert.deepEqual(before.headers,after.headers);
  if(options.entries!==1201)assert.equal(before.body,after.body);else{assert.doesNotMatch(before.body,/Dirección general/);assert.match(after.body,/Dirección general/);}
  console.log(JSON.stringify({options,status:after.status,queriesBefore:before.queries,queriesAfter:after.queries,
    evidenceRowsBefore:before.rows,evidenceRowsAfter:after.rows,metadataEntriesBefore:before.metadataEntries,metadataEntriesAfter:after.metadataEntries,
    sameCSV:before.body===after.body,scope:'actual route/SDK with mocked HTTP; counts, not heap bytes or SQL latency'}));
}
