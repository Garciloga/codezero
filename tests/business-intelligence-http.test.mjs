import test from 'node:test';
import assert from 'node:assert/strict';
import {handleBIExportRequest} from '../lib/business-intelligence/http-export.mjs';
import {generateReport} from '../lib/business-intelligence/engine.mjs';

const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const base='http://localhost:3000/api/bi/'+org+'/export?from=2026-10-01&to=2026-10-01';
const row=(segment='overall')=>({organization_id:org,day:'2026-10-01',segment,metric:'revenue_cents',value:777});
const loader=async(organizationId,query)=>({
 report:generateReport([row()],{organizationId,from:query.from,to:query.to,segment:query.segment,source:query.mode}),
 organizationName:'Synthetic QA Organization'
});
const call=(url,load=loader,env={})=>handleBIExportRequest(new Request(url),org,load,env);

test('approved demo summary CSV is private, source-tagged and non-executable',async()=>{
 const response=await call(base+'&mode=simulated&format=csv');
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-type'),/text\/csv/);
 assert.match(response.headers.get('cache-control'),/private, no-store/);
 assert.equal(response.headers.get('vary'),'Cookie');
 assert.match(response.headers.get('content-disposition'),/garciloga-bi-simulated-summary/);
 const bytes=new Uint8Array(await response.clone().arrayBuffer());
 assert.deepEqual(Array.from(bytes.slice(0,3)),[0xEF,0xBB,0xBF]);
 const body=await response.text();
 assert.match(body,/Ingresos confirmados/);
 assert.match(body,/simulated/);
 assert.ok(!body.includes(org));
});
test('XLSX executive summary is a real ZIP with the expected media type',async()=>{
 const response=await call(base+'&mode=simulated&format=xlsx&scope=summary');
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-type'),/spreadsheetml/);
 const body=Buffer.from(await response.arrayBuffer());
 assert.equal(body.readUInt32LE(0),0x04034b50);
 assert.equal(body.readUInt32LE(body.length-22),0x06054b50);
});
test('live detail stays forbidden without both organization-specific gates',async()=>{
 const url=base+'&mode=live&scope=detail&format=csv';
 const blocked=await call(url);
 assert.equal(blocked.status,403);
 assert.deepEqual(await blocked.json(),{error:'LIVE_DETAIL_NOT_APPROVED'});
 const globallyApproved=await call(url,loader,{GARCILOGA_BI_SEGMENTS_APPROVED:'1'});
 assert.equal(globallyApproved.status,403);
 const anotherOrg=await call(url,loader,{GARCILOGA_BI_SEGMENTS_APPROVED:'1',GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST:other});
 assert.equal(anotherOrg.status,403);
 const allowed=await call(url,loader,{GARCILOGA_BI_SEGMENTS_APPROVED:'1',GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST:org});
 assert.equal(allowed.status,200);
 assert.match(await allowed.text(),/"2026-10-01","revenue_cents","overall","777","MXN_cents","live"/);
});
test('live detail not approved is denied before accessing the tenant loader',async()=>{
 let called=0;
 const notCalled=async()=>{called++;throw Error('TENANT_READER_MUST_NOT_RUN');};
 const url=base+'&mode=live&scope=detail&format=xlsx';
 for(const env of [{},{GARCILOGA_BI_SEGMENTS_APPROVED:'1'},
  {GARCILOGA_BI_SEGMENTS_APPROVED:'1',GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST:other}]){
  const response=await call(url,notCalled,env);
  assert.equal(response.status,403);
  assert.deepEqual(await response.json(),{error:'LIVE_DETAIL_NOT_APPROVED'});
  assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
  assert.equal(response.headers.get('content-disposition'),null);
 }
 assert.equal(called,0,'the missing privacy grant cannot trigger data reads');
 const approved={GARCILOGA_BI_SEGMENTS_APPROVED:'1',GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST:org};
 const response=await call(url,async()=>{called++;return loader(org,{from:'2026-10-01',to:'2026-10-01',segment:'all',mode:'live'});},approved);
 assert.equal(response.status,200,'organization-approved detail still works');
 assert.equal(called,1);
});

test('duplicate and invalid parameters reject without calling loader',async()=>{
 let calls=0;const notCalled=async()=>{calls++;throw Error('LOADER_CALLED')};
 const examples=[
  [base+'&format=csv&format=xlsx',400,'AMBIGUOUS_QUERY'],
  [base+'&format=html',400,'INVALID_FORMAT'],
  [base+'&format=csv&scope=private',400,'INVALID_SCOPE'],
  [base+'&format=csv&from=2026-10-02',400,'AMBIGUOUS_QUERY'],
  [base+'&format=csv&from=',400,'AMBIGUOUS_QUERY'],
  [base+'&format=csv&user_id=other-user',400,'INVALID_QUERY'],
  [base+'&format=xlsx&organization_id='+other,400,'INVALID_QUERY'],
  [base+'&format=csv&team=private',400,'INVALID_QUERY'],
  [base+'&format=xlsx&lang=en',400,'INVALID_QUERY'],
  [base+'&format=csv&scope=summary&extra=1',400,'INVALID_QUERY'],
  ['http://localhost:3000/api/bi/'+org+'/export?from=not-a-date&to=2026-10-01&format=csv',400,'INVALID_QUERY'],
 ];
 for(const [url,status,code] of examples){
  const response=await call(url,notCalled);
  assert.equal(response.status,status,url);
  assert.equal((await response.json()).error,code,url);
 }
 assert.equal(calls,0);
});
test('unauthorized and failing source do not leak details',async()=>{
 for(const [err,status,code] of [
  [Object.assign(Error('personal record'),{status:404}),404,'NOT_FOUND'],
  [Object.assign(Error('tenant denied'),{status:403}),403,'REPORT_UNAVAILABLE'],
  [Error('private payment details'),503,'REPORT_UNAVAILABLE'],
 ]){
  const response=await call(base+'&format=csv',async()=>{throw err});
  assert.equal(response.status,status);
  assert.deepEqual(await response.json(),{error:code});
  assert.match(response.headers.get('cache-control'),/no-store/);
 }
});

test('trend export is authorized organization-level output, not detailed observations',async()=>{
 const url=base+'&mode=live&scope=trend&format=csv';
 const response=await call(url);
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-disposition'),/live-trend/);
 const body=await response.text();
 assert.match(body,/Adopcion diaria/);
 assert.match(body,/MXN_cents/);
 assert.doesNotMatch(body,/overall/);
 assert.doesNotMatch(body,/aaaaaaaa-aaaa/);
 const excel=await call(base+'&mode=live&scope=trend&format=xlsx');
 assert.equal(excel.status,200);
 assert.match(excel.headers.get('content-type'),/spreadsheetml/);
 const unauthorized=await call(url,async()=>{throw Object.assign(Error('secret'),{status:404})});
 assert.equal(unauthorized.status,404);
});

test('export refuses mismatched tenant, time window, segment or source before serialization',async()=>{
 const fixture=generateReport([row()],{organizationId:org,from:'2026-10-01',to:'2026-10-01',source:'simulated'});
 const badReports=[
  {...fixture,organizationId:other},
  {...fixture,source:'live'},
  {...fixture,bounds:{...fixture.bounds,from:'2026-09-30'}},
  {...fixture,bounds:{...fixture.bounds,to:'2026-10-02'}},
  {...fixture,bounds:{...fixture.bounds,days:2}},
  {...fixture,bounds:{...fixture.bounds,previousFrom:'2026-09-29'}},
  {...fixture,bounds:{...fixture.bounds,previousTo:'2026-09-29'}},
  {...fixture,selectedSegment:'other_team'}
 ];
 for(const bad of badReports){
  const response=await call(base+'&mode=simulated&format=csv&scope=detail',async()=>({report:bad}));
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{error:'REPORT_UNAVAILABLE'});
  assert.match(response.headers.get('cache-control'),/no-store/);
 }
 // Same temporal integrity applies to whole-company Excel and summary CSV.
 for(const suffix of ['&format=xlsx&scope=summary','&format=csv&scope=trend']){
  const bad={...fixture,bounds:{...fixture.bounds,previousTo:'2026-09-29'}};
  const response=await call(base+'&mode=simulated'+suffix,async()=>({report:bad}));
  assert.equal(response.status,503,suffix);
  assert.deepEqual(await response.json(),{error:'REPORT_UNAVAILABLE'});
  assert.equal(response.headers.get('content-disposition'),null);
 }
 const matching=await call(base+'&mode=simulated&format=csv&scope=detail');
 assert.equal(matching.status,200);
 assert.match(await matching.text(),/MXN_cents/);
});
