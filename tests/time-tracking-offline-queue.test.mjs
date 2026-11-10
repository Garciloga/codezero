import {test} from 'node:test';
import assert from 'node:assert/strict';
import {punchQueueKey,readPunchQueue,appendPunch,acknowledgePunches,hasLegacyPunchQueue} from '../lib/time-tracking/offline-queue.ts';
import {attendanceActorError} from '../lib/time-tracking/actor-binding.ts';
const user='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const punch=id=>({clientPunchId:id,type:'CLOCK_IN',recordedAtUtc:'2026-11-10T10:00:00Z'});
function storage(){const data=new Map();return {data,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};}
test('queues isolate company and user; legacy records are never migrated or exposed',()=>{
 const s=storage(),a=punchQueueKey('A',user),b=punchQueueKey('A',other),c=punchQueueKey('B',user);
 const raw=JSON.stringify([punch('legacy')]);s.setItem('tt-queue:A',raw);
 appendPunch(s,a,punch('a'));appendPunch(s,c,punch('c'));
 assert.deepEqual(readPunchQueue(s,b),[]);assert.deepEqual(readPunchQueue(s,c),[punch('c')]);
 assert.equal(hasLegacyPunchQueue(s,'A'),true);assert.equal(s.getItem('tt-queue:A'),raw);
 assert.notEqual(punchQueueKey('a:b','c'),punchQueueKey('a','b:c'));
});
test('acks preserve concurrent arrivals, unknown IDs, partial replies and retry identity',()=>{
 const s=storage(),key=punchQueueKey('A',user),first=punch('first'),second=punch('second');
 appendPunch(s,key,first);appendPunch(s,key,second);appendPunch(s,key,first);
 assert.equal(readPunchQueue(s,key).length,2);
 let ack=acknowledgePunches(s,key,[first],[{clientPunchId:'not-sent',status:'ACCEPTED'}]);
 assert.equal(ack.complete,false);assert.deepEqual(readPunchQueue(s,key),[first,second]);
 ack=acknowledgePunches(s,key,[first],[{clientPunchId:'first',status:'DUPLICATE'}]);
 assert.equal(ack.complete,true);assert.deepEqual(readPunchQueue(s,key),[second]);
 ack=acknowledgePunches(s,key,[second],[{clientPunchId:'second',status:'REJECTED'}]);
 assert.equal(ack.rejected,1);assert.deepEqual(readPunchQueue(s,key),[]);
});
test('corrupt and unavailable storage cannot silently replace or claim a saved mark',()=>{
 const s=storage(),key=punchQueueKey('A',user);
 for(const raw of ['broken','{}','[null]','[{"type":"CLOCK_IN"}]']){
  s.setItem(key,raw);assert.throws(()=>appendPunch(s,key,punch('new')),/OFFLINE_QUEUE_UNREADABLE/);assert.equal(s.getItem(key),raw);
 }
 const blocked={getItem:()=>null,setItem:()=>{throw Error('QuotaExceededError');}};
 assert.throws(()=>appendPunch(blocked,key,punch('new')),/QuotaExceededError/);
});
test('v2 actor is mandatory and cannot override authenticated identity; unversioned legacy remains supported',()=>{
 assert.equal(attendanceActorError(undefined,user,true),'PUNCH_ACTOR_REQUIRED');
 assert.equal(attendanceActorError(other,user,true),'ATTENDANCE_ACTOR_MISMATCH');
 assert.equal(attendanceActorError('bad',user),'ATTENDANCE_ACTOR_MISMATCH');
 assert.equal(attendanceActorError(user,user,true),null);assert.equal(attendanceActorError(user.toUpperCase(),user,true),null);
 assert.equal(attendanceActorError(undefined,user,false),null);
});
