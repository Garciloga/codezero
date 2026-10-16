import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSupportEvidenceCursor,planSupportEvidencePage,SUPPORT_EVIDENCE_PAGE_SIZE}
  from '../lib/support-evidence-pagination.mjs';
const rows = (start,count)=>Array.from({length:count},(_,i)=>({scan_id:start+i}));

test('empty cursor starts new read, existing token has snapshot and position',()=>{
  assert.deepEqual(parseSupportEvidenceCursor(null),{snapshot:null,after:0});
  assert.deepEqual(parseSupportEvidenceCursor('301.100'),{snapshot:301,after:100});
  assert.ok(Object.isFrozen(parseSupportEvidenceCursor('301.100')));
});
test('rejects injection, malformed, oversize and impossible cursor positions',()=>{
  for(const x of ['-1.0','1.1','0.0','1.-1','01.0','1.00','1.1,or.true',
    '1.0;delete','1.0\n','9007199254740992.0','11.12','1.0.0',{},42]){
      assert.throws(()=>parseSupportEvidenceCursor(x),/INVALID_SUPPORT_CURSOR/);
    }
});
test('single page returns no token and preserves order',()=>{
  const input=rows(1,3);const p=planSupportEvidencePage(input,100,0);
  assert.deepEqual(p,{page:input,hasMore:false,nextCursor:null});
  assert.ok(Object.isFrozen(p.page));assert.ok(Object.isFrozen(p));
});
test('101-row lookahead provides stable, exact 100-row pages',()=>{
  assert.equal(SUPPORT_EVIDENCE_PAGE_SIZE,100);
  const p=planSupportEvidencePage(rows(1,101),301,0);
  assert.equal(p.page.length,100);assert.equal(p.page.at(-1).scan_id,100);
  assert.equal(p.nextCursor,'301.100');assert.equal(p.hasMore,true);
  const second=planSupportEvidencePage(rows(101,101),301,100);
  assert.equal(second.nextCursor,'301.200');
  assert.equal(second.page[0].scan_id,101);
  const final=planSupportEvidencePage(rows(201,101),301,200);
  assert.equal(final.nextCursor,'301.300');
  const last=planSupportEvidencePage(rows(301,1),301,300);
  assert.equal(last.hasMore,false);assert.equal(last.page[0].scan_id,301);
});
test('empty set and exact page boundary fail safely without phantom results',()=>{
  assert.deepEqual(planSupportEvidencePage([],0),{page:[],hasMore:false,nextCursor:null});
  const exact=planSupportEvidencePage(rows(1,100),100);
  assert.equal(exact.nextCursor,null);
});
test('snapshot excludes future insertions and validates monotonicity',()=>{
  for(const data of [[{scan_id:0}],[{scan_id:4},{scan_id:4}],
    [{scan_id:2},{scan_id:1}],[{scan_id:11}],[{scan_id:'2'}]]){
    assert.throws(()=>planSupportEvidencePage(data,10),/INVALID_SUPPORT_PAGE_ROW/);
  }
});
test('rejects unbounded batches, invalid snapshots and mismatched after',()=>{
  assert.throws(()=>planSupportEvidencePage(rows(1,102),200),/INVALID_SUPPORT_PAGE/);
  for(const [snapshot,after] of [[NaN,0],[-1,0],[10,11],[10,-1],[10,1.5]]){
    assert.throws(()=>planSupportEvidencePage([],snapshot,after),/INVALID_SUPPORT_PAGE/);
  }
});
test('a replay with cursor returns next rows and cannot repeat last record',()=>{
  const a=planSupportEvidencePage(rows(1,101),201);
  const c=parseSupportEvidenceCursor(a.nextCursor);
  const b=planSupportEvidencePage(rows(c.after+1,101),c.snapshot,c.after);
  assert.equal(b.page[0].scan_id,a.page.at(-1).scan_id+1);
});
