import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const{readBoundedOffsetRows:read}=loadTs('lib/bounded-offset-rows.ts');

test('local page consumer gets validated rows without retaining a full row array',async()=>{
  const pages=[],offsets=[];let total=0;
  const result=await read(async(from,to,first)=>{offsets.push([from,to,first]);return{
    data:Array.from({length:Math.min(100,1201-from)},(_,i)=>({id:String(from+i),value:1})),error:null,count:first?1201:null};
  },{maximum:2000,pageSize:500,key:r=>r.id,errorCode:'FAILED',retainRows:false,onPage:page=>{pages.push(page.length);total+=page.reduce((n,r)=>n+r.value,0);}});
  assert.deepEqual(result,{rows:[],truncated:false});assert.equal(total,1201);assert.equal(pages.length,13);
  assert.deepEqual(offsets.map(r=>r[0]),Array.from({length:13},(_,i)=>i*100));
});

test('retention remains the default and the conservative maximum remains unchanged',async()=>{
  const result=await read(async()=>({data:[{id:'a'},{id:'b'}],error:null,count:2}),{maximum:2,pageSize:2,key:r=>r.id,errorCode:'FAILED'});
  assert.equal(result.rows.length,2);assert.equal(result.truncated,true);
});

test('invalid later pages do not reach the consumer and callback failures stop further reads',async()=>{
  let calls=0,consumed=0;
  await assert.rejects(read(async()=>({data:[{id:'same'}],count:++calls===1?2:null,error:null}),{
    maximum:10,pageSize:1,key:r=>r.id,errorCode:'FAILED',retainRows:false,onPage:()=>{consumed++;}}),/FAILED/);
  assert.equal(consumed,1);assert.equal(calls,2);
  calls=0;await assert.rejects(read(async()=>{calls++;return{data:[{id:'a'}],count:2,error:null};},{maximum:10,pageSize:1,
    key:r=>r.id,errorCode:'FAILED',retainRows:false,onPage:()=>{throw Error('local consumer failed');}}),/local consumer failed/);
  assert.equal(calls,1);
});

test('dropping rows without an explicit consumer is rejected before any fetch',async()=>{
  let calls=0;await assert.rejects(read(async()=>{calls++;return{data:[],count:0,error:null};},{maximum:10,pageSize:1,key:r=>r.id,errorCode:'FAILED',retainRows:false}),/FAILED/);
  assert.equal(calls,0);
});

test('async consumers provide backpressure and async rejection prevents the next page',async()=>{
  let release,started,calls=0;const held=new Promise(resolve=>{release=resolve;}),seen=new Promise(resolve=>{started=resolve;});
  const result=read(async(from)=>{calls++;return{data:[{id:String(from)}],count:2,error:null};},{maximum:10,pageSize:1,
    key:r=>r.id,errorCode:'FAILED',retainRows:false,onPage:async()=>{started();await held;}});
  await seen;assert.equal(calls,1);release();assert.deepEqual(await result,{rows:[],truncated:false});assert.equal(calls,2);
  calls=0;await assert.rejects(read(async()=>{calls++;return{data:[{id:'a'}],count:2,error:null};},{maximum:10,pageSize:1,key:r=>r.id,
    errorCode:'FAILED',retainRows:false,onPage:async()=>{throw Error('async consumer failed');}}),/async consumer failed/);assert.equal(calls,1);
});
