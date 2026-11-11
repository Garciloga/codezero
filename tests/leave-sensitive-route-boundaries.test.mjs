import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const json=(value,status=200)=>Response.json(value,{status});
const request=(path,body)=>new Request('http://fixture.invalid'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function decisionFixture({employee=3,subject=4,denied=null,missing=false}={}){
 const calls={auth:[],filters:[],rpc:[]};
 const actor={org:id(101),userId:id(1),employeeId:id(employee),admin:{
  from(table){assert.equal(table,'leave_requests');return {select(){return this;},eq(k,v){calls.filters.push([k,v]);return this;},async maybeSingle(){return {data:missing?null:{id:id(10),employee_id:id(subject),status:'PENDING_APPROVAL'},error:null};}};},
  async rpc(name,args){calls.rpc.push({name,args});return {data:{status:'APPROVED'},error:null};}
 }};
 const route=loadTs('app/api/v1/leave/requests/[id]/decision/route.ts',{'../../../../../../../lib/time-tracking/server':{
  json,isUuid:v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v),readJson:r=>r.json(),
  async ttActor(_req,org,options){calls.auth.push({org,options});return denied?{error:json({error:denied},403)}:actor;}
 }});
 return {route,calls};
}
test('real approval route rejects own approval and unauthenticated/unauthorized actors before any RPC',async()=>{
 for(const denial of [null,'FORBIDDEN']){
  const {route,calls}=decisionFixture({employee:3,subject:3,denied:denial});
  const response=await route.POST(request('/decision',{organizationId:id(101),decision:'APPROVED'}),{params:Promise.resolve({id:id(10)})});
  assert.equal(response.status,403);assert.equal(calls.rpc.length,0);assert.equal(calls.auth[0].options.need,'manager');
  if(!denial){assert.equal((await response.json()).error,'SELF_APPROVAL_FORBIDDEN');assert.deepEqual(calls.filters,[['tenant_id',id(101)],['id',id(10)]]);}
  else assert.equal(calls.filters.length,0);
 }
});
test('real approval route binds tenant and actor to verified context and preserves idempotency',async()=>{
 const {route,calls}=decisionFixture();
 const payload={organizationId:id(102),actorId:id(999),decision:'APPROVED',idempotencyKey:id(20)};
 const response=await route.POST(request('/decision',payload),{params:Promise.resolve({id:id(10)})});
 assert.equal(response.status,200);assert.equal(calls.auth[0].org,id(102),'organization input is delegated to real actor authorization');
 assert.deepEqual(calls.filters,[['tenant_id',id(101)],['id',id(10)]]);
 assert.equal(calls.rpc.length,1);assert.equal(calls.rpc[0].name,'leave_advance_approval');
 assert.equal(calls.rpc[0].args.p_tenant,id(101));assert.equal(calls.rpc[0].args.p_actor,id(1));assert.equal(calls.rpc[0].args.p_idempotency,id(20));
 const absent=decisionFixture({missing:true});assert.equal((await absent.route.POST(request('/decision',payload),{params:Promise.resolve({id:id(10)})})).status,404);assert.equal(absent.calls.rpc.length,0);
});
test('employee full, Pocket and view-only cannot use policy/grant POSTs when actor authorization denies admin scope',async()=>{
 for(const role of ['employee-full','employee-pocket','view-only','outsider'])for(const kind of ['policies','grants']){
  let auth=0,db=0;
  const prefix='../../../../../lib/';
  const mocks={
   [prefix+'time-tracking/server']:{json,isUuid:()=>true,readJson:r=>r.json(),async ttActor(_req,_org,options){auth++;assert.equal(options.need,'admin');assert.equal(options.mutating,true);return {error:json({error:role==='outsider'?'FORBIDDEN':'ADMIN_REQUIRED'},403)};}},
   [prefix+'leave/policy-customization']:{validateCustomLeavePolicy:()=>[]},
   [prefix+'leave/engine']:{unitsInt:()=>{db++;throw Error('unexpected grant execution');}}
  };
  const route=loadTs('app/api/v1/leave/'+kind+'/route.ts',mocks);
  const response=await route.POST(request('/'+kind,{organizationId:id(101),employeeId:id(3),units:1000,name:'Intento propio'}));
  assert.equal(response.status,403);assert.equal(auth,1);assert.equal(db,0);
 }
});
