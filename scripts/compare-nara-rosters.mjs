import assert from 'node:assert/strict';
import {naraRosterFixture} from '../tests/helpers/nara-roster-fixture.mjs';
const[pageFile,csvFile,readerFile]=process.argv.slice(2);
if(!readerFile)throw Error('Usage: node scripts/compare-nara-rosters.mjs <baseline-page.tsx> <baseline-csv.ts> <baseline-reader.ts>');
async function run(options,file,readerFile){const x=naraRosterFixture({...options,file,readerFile});
  const result=await x.read();return{body:options.kind==='csv'?await result.text():result,status:options.kind==='csv'?result.status:200,
    queries:x.requests.length,companies:x.transferred.filter(p=>p.table==='crm_accounts').reduce((n,p)=>n+p.rows,0),
    archives:x.transferred.filter(p=>p.table==='crm_outbound_account_archives').reduce((n,p)=>n+p.rows,0)};}
for(const kind of['page','csv'])for(const options of[{accounts:12,archives:3,apiCap:1000},{accounts:200,archives:100,apiCap:1000},{accounts:205,archives:105,apiCap:37}]){
  const input={...options,kind},before=await run(input,kind==='page'?pageFile:csvFile,readerFile),after=await run(input);
  assert.equal(before.status,after.status);
  if(options.apiCap===37){assert.equal(before.companies,37);assert.equal(after.companies,205);assert.equal(after.archives,105);}
  else assert.equal(after.body,before.body);
  console.log(JSON.stringify({kind,options,queriesBefore:before.queries,queriesAfter:after.queries,companiesBefore:before.companies,
    companiesAfter:after.companies,archivesBefore:before.archives,archivesAfter:after.archives,sameOutput:before.body===after.body,
    scope:'actual SDK with mocked HTTP; completeness/query counts, not SQL latency or Web Vitals'}));
}
