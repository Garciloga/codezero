import test from 'node:test';
import assert from 'node:assert/strict';
import {collectBIRows,normalizeBIValue,normalizeBIRow} from '../lib/business-intelligence/transport.mjs';
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const row=(i,org=A,value='0')=>({organization_id:org,day:'2026-10-01',metric:'activity_events',segment:'s'+i,value});
test('decimal bigint strings are losslessly validated',()=>{
 assert.equal(normalizeBIValue('0'),0);
 assert.equal(normalizeBIValue('1000000000000'),1000000000000);
 assert.equal(normalizeBIValue(Number.MAX_SAFE_INTEGER),Number.MAX_SAFE_INTEGER);
 for(const invalid of [null,undefined,'',false,'1e3','+1','-1','01','1.5',' 1','Infinity',Number.NaN,1.5,-1,
  '9007199254740992','9007199254740993'])
  assert.throws(()=>normalizeBIValue(invalid),/INVALID_BI_VALUE/);
});
test('mixed-tenant rows stop the entire read before aggregation',async()=>{
 await assert.rejects(()=>collectBIRows(async()=>[row(1,B)],A),/TENANT_SCOPE_VIOLATION/);
});
test('reader uses bounded deterministic pages and returns every row',async()=>{
 const input=Array.from({length:5},(_,i)=>row(i,A,String(i)));
 const reads=[];
 const result=await collectBIRows(async(offset,size)=>{reads.push([offset,size]);return input.slice(offset,offset+size)},A,{pageSize:2,maxRows:5});
 assert.deepEqual(reads,[[0,2],[2,2],[4,2]]);
 assert.deepEqual(result.map(x=>x.value),[0,1,2,3,4]);
});
test('exact limit is allowed, overflow is rejected',async()=>{
 const data=Array.from({length:6},(_,i)=>row(i,A,'1'));
 const page=(offset,size)=>Promise.resolve(data.slice(offset,offset+size));
 await assert.rejects(()=>collectBIRows(page,A,{maxRows:5,pageSize:2}),/BI_ROW_LIMIT_EXCEEDED/);
 const exact=await collectBIRows((offset,size)=>Promise.resolve(data.slice(0,5).slice(offset,offset+size)),A,{maxRows:5,pageSize:2});
 assert.equal(exact.length,5);
});
test('malformed pages cannot be silently accepted',async()=>{
 await assert.rejects(()=>collectBIRows(async()=>null,A),/INVALID_BI_PAGE/);
 await assert.rejects(()=>collectBIRows(async()=>[row(1),row(2)],A,{pageSize:1}),/INVALID_BI_PAGE/);
 await assert.rejects(()=>collectBIRows(async()=>{throw Error('SOURCE_OFFLINE')},A),/SOURCE_OFFLINE/);
});

test('BI reader fails closed when a page overlaps or arrives out of order',async()=>{
 const one=row(1),two=row(2),three=row(3);
 const duplicate=async(offset)=>offset===0?[one,two]:[two,three];
 await assert.rejects(()=>collectBIRows(duplicate,A,{pageSize:2,maxRows:9}),/BI_PAGE_ORDER_VIOLATION/);
 await assert.rejects(()=>collectBIRows(async()=>[{...two,day:'2026-10-02'},one],A,{pageSize:2,maxRows:9}),/BI_PAGE_ORDER_VIOLATION/);
 const reversed=async(offset)=>offset===0?[one,two]:[{...row(0),day:'2026-09-30'}];
 await assert.rejects(()=>collectBIRows(reversed,A,{pageSize:2,maxRows:9}),/BI_PAGE_ORDER_VIOLATION/);
});
test('BI reader rejects malformed ordering keys without trusting the upstream view',async()=>{
 const invalid=[
  {...row(1),day:null},
  {...row(1),day:'2026-10-01|bad'},
  {...row(1),metric:'a|b'},
  {...row(1),segment:'équipe'}
 ];
 for(const r of invalid)await assert.rejects(
  ()=>collectBIRows(async()=>[r],A,{pageSize:2,maxRows:9}),/INVALID_BI_SORT_KEY/
 );
});

test('BI reader does not assume JS segment ordering matches PostgreSQL collation',async()=>{
 const rows=[row(2),row(1),row(0)];
 const result=await collectBIRows(async(offset,size)=>rows.slice(offset,offset+size),A,{pageSize:2,maxRows:5});
 assert.deepEqual(result.map(r=>r.segment),['s2','s1','s0']);
});

test('counted read continues after a short PostgREST page until exact authorized total',async()=>{
 const data=Array.from({length:5},(_,i)=>row(i));
 const reads=[];
 const rows=await collectBIRows(async(offset,requested)=>{
  reads.push([offset,requested]);
  return {rows:data.slice(offset,offset+2),count:data.length};
 },A,{maxRows:10,pageSize:4,requireCount:true});
 assert.deepEqual(reads,[[0,4],[2,4],[4,4]]);
 assert.deepEqual(rows.map(r=>r.segment),data.map(r=>r.segment));
});
test('counted read fails closed for a missing, shifting, truncated or excessive count',async()=>{
 await assert.rejects(()=>collectBIRows(async()=>[row(0)],A,{requireCount:true}),/BI_COUNT_REQUIRED/);
 await assert.rejects(()=>collectBIRows(async()=>({rows:[row(0)],count:null}),A,{requireCount:true}),/INVALID_BI_TOTAL/);
 const data=[row(0),row(1),row(2)];
 await assert.rejects(()=>collectBIRows(async(offset,size)=>({rows:data.slice(offset,offset+size),count:offset===0?3:4}),A,{pageSize:2,requireCount:true}),/BI_SOURCE_CHANGED/);
 await assert.rejects(()=>collectBIRows(async(offset)=>({rows:offset===0?[row(0)]:[],count:3}),A,{pageSize:2,requireCount:true}),/BI_INCOMPLETE_PAGE/);
 await assert.rejects(()=>collectBIRows(async()=>({rows:[row(0)],count:30001}),A,{requireCount:true}),/BI_ROW_LIMIT_EXCEEDED/);
 const empty=await collectBIRows(async()=>({rows:[],count:0}),A,{requireCount:true});
 assert.deepEqual(empty,[]);
});

test('counted and uncounted page modes cannot be mixed mid-read',async()=>{
 const pages=async(offset)=>offset===0?{rows:[row(0)],count:2}:[row(1)];
 await assert.rejects(()=>collectBIRows(pages,A,{pageSize:1}),/BI_COUNT_REQUIRED/);
});

test('BI read fails closed instead of issuing unbounded sequential API requests',async()=>{
 const data=Array.from({length:8},(_,i)=>row(i));
 let calls=0;
 await assert.rejects(()=>collectBIRows(async(offset)=>{
  calls++;
  return {rows:data.slice(offset,offset+1),count:data.length};
 },A,{pageSize:5,maxRows:12,maxPages:3,requireCount:true}),/BI_PAGE_LIMIT_EXCEEDED/);
 assert.equal(calls,3);
 await assert.rejects(()=>collectBIRows(async()=>[],A,{maxPages:0}),/INVALID_BI_PAGE_LIMIT/);
 await assert.rejects(()=>collectBIRows(async()=>[],A,{maxPages:97}),/INVALID_BI_PAGE_LIMIT/);
});

test('BI reader accepts canonical-equivalent UUID case but refuses malformed tenants',async()=>{
 const mixed=A.toUpperCase();
 const normalized=normalizeBIRow(row(7,A,'12'),mixed);
 assert.equal(normalized.organization_id,mixed);
 assert.equal(normalized.value,12);
 assert.throws(()=>normalizeBIRow(row(7,B),mixed),/TENANT_SCOPE_VIOLATION/);
 assert.throws(()=>normalizeBIRow({...row(7),organization_id:'not-a-uuid'},A),/TENANT_SCOPE_VIOLATION/);
 assert.throws(()=>normalizeBIRow(row(7),''),/TENANT_SCOPE_VIOLATION/);
 const result=await collectBIRows(async()=>({rows:[row(8,A,'7')],count:1}),mixed,{requireCount:true});
 assert.equal(result[0].organization_id,mixed);
});
