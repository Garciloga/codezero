import test from 'node:test';import assert from 'node:assert/strict';
import {supportReportCsv} from '../lib/support-report-csv.mjs';
const ticket=(fields={})=>({id:1,status:'open',priority:'normal',category:'tecnico',affected_module:'support',
 created_at:'2026-10-16T10:00:00.000Z',first_response_at:null,resolved_at:null,...fields});

test('CSV emits safe UTF-8 Excel text with no customer PII columns',()=>{
 const csv=supportReportCsv([ticket()]);
 assert.ok(csv.startsWith('\ufeff"ticket_id"'));
 assert.equal(csv.split('\r\n').length,3);
 assert.ok(!csv.includes('user_id'));
 assert.ok(!csv.includes('email'));
 assert.ok(!csv.includes('description'));
});
test('response and resolution durations use explicit valid timestamps',()=>{
 const csv=supportReportCsv([ticket({first_response_at:'2026-10-16T11:30:00.000Z',resolved_at:'2026-10-16T13:15:00.000Z'})]);
 assert.ok(csv.includes('"1.5","3.25"'));
});
test('CSV quotes embedded delimiters and strips CR/LF controls to avoid row injection',()=>{
 const csv=supportReportCsv([ticket({category:'User, "quoted"\r\nHACK'})]);
 assert.ok(csv.includes('"User, ""quoted""  HACK"'));
 assert.equal(csv.split('\r\n').length,3);
});
test('Excel and spreadsheet formula prefixes are neutralized',()=>{
 for(const value of ['=1+1','+SUM(2,3)','-1+2','@cmd','   =WEBSERVICE(1)']){
  const csv=supportReportCsv([ticket({category:value})]);
  const expected="'"+value.trim();
  assert.ok(csv.includes('"'+expected.replaceAll('"','""')+'"'),value);
 }
});
test('invalid rows are rejected instead of silently exporting arbitrary data',()=>{
 for(const row of [ticket({id:0}),ticket({id:1.3}),ticket({status:'root'}),ticket({priority:'unknown'}),ticket({created_at:'bad'}),null]){
  assert.throws(()=>supportReportCsv([row]),/INVALID_EXPORT_ROW/);
 }
});
test('rows are explicitly bounded to 500 and no silent truncation happens',()=>{
 assert.equal(supportReportCsv([]).split('\r\n').length,2);
 const rows=Array.from({length:500},(_,i)=>ticket({id:i+1}));
 assert.equal(supportReportCsv(rows).split('\r\n').length,502);
 assert.throws(()=>supportReportCsv([...rows,ticket({id:501})]),/INVALID_EXPORT_ROWS/);
 assert.throws(()=>supportReportCsv('oops'),/INVALID_EXPORT_ROWS/);
});
test('absent timestamps produce blank duration rather than fabricated numbers',()=>{
 const csv=supportReportCsv([ticket({first_response_at:null,resolved_at:'bad'})]);
 assert.ok(csv.endsWith('"",""\r\n'));
});
