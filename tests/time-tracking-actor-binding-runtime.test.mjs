import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const user='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const org='00000000-0000-4000-8000-000000000101';
function fixture(kind,{authError=null,role='employee'}={}){
 let reads=0;
 const prefix=kind==='post'?'../../../../lib/':'../../../../../../lib/';
 const actor={userId:user,org,role,employeeId:user,isManager:role==='admin'||role==='owner',isAdmin:role==='admin'||role==='owner',admin:{from(){throw Error('unexpected DB write');}}};
 const {POST,GET}=loadTs(kind==='post'?'app/api/v1/punches/route.ts':'app/api/v1/employees/[id]/shift-status/route.ts',{
  [prefix+'time-tracking/server']:{
   readJson:async req=>req.json(),ttActor:async()=>authError?{error:Response.json({error:authError},{status:403})}:actor,
   json:(body,status=200)=>Response.json(body,{status}),isUuid:()=>true,
   loadEmployeeContext:async()=>{reads++;return null;}
  },
  [prefix+'time-tracking/capture']:{validatePunchShape:()=>null},
  [prefix+'time-tracking/proactive']:{},[prefix+'time-tracking/engine']:{},
  [prefix+'time-tracking/presence-shield']:{checkPresence(){throw Error('unexpected presence access');},recordPresence(){throw Error('unexpected presence write');}},
  [prefix+'time-tracking/leave-coverage-server']:{},[prefix+'time-tracking/leave-reconciliation']:{},
  [prefix+'time-tracking/time']:{},[prefix+'time-tracking/period-lock']:{},
  [prefix+'time-tracking/employee-attendance-access']:{canAccessEmployeeAttendance:async()=>true},
  [prefix+'hr/employment-window-server']:{},[prefix+'leave/server']:{}
 });
 return {reads:()=>reads,post:body=>POST(new Request('https://qa.test/api/v1/punches',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId:org,punches:[{type:'CLOCK_IN'}],...body})})),get:expected=>GET(new Request('https://qa.test/api/v1/employees/me/shift-status?organizationId='+org,{headers:expected?{'X-Garciloga-Actor':expected}:{}}),{params:Promise.resolve({id:'me'})})};
}
test('actual POST rejects unbound v2 offline and stale identities before employee reads/writes for all roles',async()=>{
 for(const role of ['owner','admin','employee'])for(const body of [{isOfflineSync:true,offlineQueueVersion:2},{isOfflineSync:true,expectedUserId:other},{isOfflineSync:false,expectedUserId:other},{expectedUserId:'invalid'}]){
  const f=fixture('post',{role}),r=await f.post(body);assert.equal(r.status,409);assert.equal(f.reads(),0);
  assert.match((await r.json()).error,/PUNCH_ACTOR_REQUIRED|ATTENDANCE_ACTOR_MISMATCH/);
 }
});
test('authentication/permission denial stays authoritative before identity checks',async()=>{
 for(const authError of ['AUTH_REQUIRED','FORBIDDEN','MODULE_PERMISSION_DENIED']){
  const f=fixture('post',{authError}),r=await f.post({isOfflineSync:true,expectedUserId:other});
  assert.equal((await r.json()).error,authError);assert.equal(f.reads(),0);
 }
});
test('matching v2 offline and legacy requests reach existing employee checks, without selecting from user input',async()=>{
 for(const body of [{expectedUserId:user,isOfflineSync:true,offlineQueueVersion:2},{isOfflineSync:false},{isOfflineSync:true}]){
  const f=fixture('post'),r=await f.post(body);assert.equal(f.reads(),1);assert.equal((await r.json()).error,'EMPLOYEE_INACTIVE');
 }
});
test('actual shift-status GET rejects stale page headers before reading attendance; legacy headerless GET stays compatible',async()=>{
 const bad=fixture('get'),r=await bad.get(other);assert.equal(r.status,409);assert.equal(bad.reads(),0);
 for(const expected of [undefined,user]){const f=fixture('get');await f.get(expected);assert.equal(f.reads(),1);}
});

test('a malformed or unknown version is rejected before employee reads/writes',async()=>{
 for(const offlineQueueVersion of ['2',null,3]){const f=fixture('post');const r=await f.post({offlineQueueVersion,expectedUserId:user});assert.equal(r.status,400);assert.equal((await r.json()).error,'INVALID_OFFLINE_QUEUE_VERSION');assert.equal(f.reads(),0);}
});
