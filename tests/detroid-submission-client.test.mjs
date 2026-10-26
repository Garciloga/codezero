import test from 'node:test';
import assert from 'node:assert/strict';
import {readSubmission,sendSubmission} from '../lib/detroid/client.ts';
const id='attempt-1',revision=3;
const submission={requestId:'44444444-4444-4444-8444-444444444444',draft:'Una propuesta basada en hechos comprobables, riesgos explícitos, próximos pasos y responsables que comprobarán la adopción antes de renovar el servicio.',assistance:'independent'};
const receipt={submissionId:submission.requestId,attemptId:id,sourceRevision:revision,submittedAt:'2026-10-26T12:00:00Z',reviewState:'pending_human_review',activityKey:'detroid-cs-am-renewal-adoption'};
const status={id,revision,receipt};
test('lost submission acknowledgment retries the exact payload and confirms from status only',async()=>{
 const bodies=[];let lost=true;
 const fetcher=async(url,init)=>{assert.equal(init.cache,'no-store');assert.equal(init.credentials,'same-origin');if(init.method==='POST'){bodies.push(init.body);if(lost){lost=false;throw Error('lost after commit');}return Response.json(receipt);}return Response.json(status);};
 await assert.rejects(sendSubmission(id,revision,submission,undefined,fetcher));
 assert.equal((await sendSubmission(id,revision,submission,undefined,fetcher)).outcome,'submitted');assert.equal(bodies[0],bodies[1]);
});
test('conflicts reconcile existing receipts without claiming a different draft was delivered',async()=>{
 for(const [error,other,expected]of [['REVISION_CONFLICT',false,'submitted'],['DETROID_ALREADY_SUBMITTED',true,'existing'],['REQUEST_CONFLICT',false,'existing']]){
  const result=await sendSubmission(id,revision,submission,undefined,async(url,init)=>init.method==='POST'?Response.json({error},{status:409}):Response.json({...status,revision:4,receipt:other?{...receipt,submissionId:'55555555-5555-4555-8555-555555555555'}:receipt}));
  assert.equal(result.outcome,expected);
 }
});
test('unavailable, malformed and stale reads cannot be mistaken for no delivery',async()=>{
 for(const value of [{id,revision},{...status,receipt:{}},{...status,id:'foreign'},{...status,receipt:{...receipt,attemptId:'foreign'}},{...status,receipt:null,revision:4}])await assert.rejects(readSubmission(id,revision,undefined,async()=>Response.json(value)));
 await assert.rejects(readSubmission(id,revision,undefined,async()=>Response.json({}, {status:503})),e=>e.problem==='retry');
 assert.deepEqual(await readSubmission(id,revision,undefined,async()=>Response.json({id,revision,receipt:null})),{id,revision,receipt:null});
 await assert.rejects(sendSubmission(id,revision,submission,undefined,async(url,init)=>init.method==='POST'?Response.json({error:'REVISION_CONFLICT'},{status:409}):Response.json({id,revision,receipt:null})),e=>e.problem==='conflict');
});
test('successful write still requires a valid readback; unicode request limit is checked before network',async()=>{
 await assert.rejects(sendSubmission(id,revision,submission,undefined,async(url,init)=>init.method==='POST'?Response.json(receipt):Response.json({}, {status:503})),e=>e.problem==='retry');
 let called=false;
 for(const draft of ['short','😀'.repeat(9000)])await assert.rejects(sendSubmission(id,revision,{...submission,draft},undefined,async()=>{called=true;return Response.json(receipt);}),e=>e.problem==='invalid');
 assert.equal(called,false);
});
