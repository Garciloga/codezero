import assert from 'node:assert/strict';
import {naraSalesEvidenceFixture} from '../tests/helpers/nara-sales-evidence-fixture.mjs';
import {sdkInboxFixture,leadRows,stateRows} from '../tests/helpers/crm-lead-inbox-fixture.mjs';
const [pageFile,crmFile] = process.argv.slice(2);
if (!pageFile||!crmFile) throw Error('Usage: node scripts/compare-nara-sales-evidence.mjs <baseline-page.tsx> <baseline-crm-reader.ts>');
for (const options of [{entries:12},{entries:1201},{entries:1201,apiCap:100},{entries:6000,apiCap:5000,targetAt:5000}]) {
  const before = naraSalesEvidenceFixture({...options,file:pageFile}),after = naraSalesEvidenceFixture(options);
  const oldHTML = await before.render(),html = await after.render();
  const rowsBefore = before.transferred.reduce((n,p)=>n+p.rows,0),rowsAfter = after.transferred.reduce((n,p)=>n+p.rows,0);
  if (rowsBefore===rowsAfter) assert.equal(html,oldHTML);
  else {assert.doesNotMatch(oldHTML,/Dirección general/);assert.match(html,/Dirección general/);}
  console.log(JSON.stringify({kind:'evidence',options,rowsBefore,rowsAfter,queriesBefore:before.requests.length,
    queriesAfter:after.requests.length,sameHTML:html===oldHTML,scope:'actual SDK with mocked HTTP; not latency or complete history beyond 5,000'}));
}
for (const options of [{leads:leadRows(12),states:stateRows(9)},
  {leads:leadRows(1201),states:stateRows(901),apiCap:100}, {leads:leadRows(10000),states:[]}]) {
  const before = sdkInboxFixture({...options,readerFile:crmFile}),after = sdkInboxFixture(options);
  assert.deepEqual(await after.read('everything',10000),await before.read('everything',10000));
  assert.deepEqual(after.requests,before.requests);
  console.log(JSON.stringify({kind:'shared-reader-extraction',leads:options.leads.length,queries:after.requests.length,sameDTO:true,sameQueries:true}));
}
