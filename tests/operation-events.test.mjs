import test from 'node:test';
import assert from 'node:assert/strict';
import {operationEvent,operationOutcome,observedHandler,operationAlerts} from '../lib/operation-events.mjs';
test('operation metadata excludes raw identities, credentials, PII and arbitrary properties',()=>{
 const input={event:'ticket',status:503,durationMs:7,actor:'person@example.com',tenant:'tenant-id',key:'test-key',body:'password=secret',email:'secret@example.com',environment:'production'};
 const a=operationEvent(input);assert.equal(a.actor.length,32);assert.ok(!JSON.stringify(a).includes('example.com'));assert.ok(!JSON.stringify(a).includes('password'));assert.equal(a.tenant.length,32);
 assert.notEqual(a.actor,operationEvent({...input,key:'other-key'}).actor);assert.equal(a.actor,operationEvent(input).actor);
 assert.throws(()=>operationEvent({...input,event:'raw password'}));assert.throws(()=>operationEvent({...input,status:600}));
 assert.equal(operationEvent({...input,key:undefined}).actor,null);
});
test('observer keeps responses and original exceptions when telemetry fails',async()=>{
 const response=new Response('private content',{status:403}),seen=[];
 const f=observedHandler(async()=>response,async(...args)=>{seen.push(args);throw Error('sink down')},()=>100);
 assert.equal(await f(),response);assert.deepEqual(seen,[[403,0]]);
 const original=Error('original');await assert.rejects(observedHandler(async()=>{throw original},async()=>{throw Error('sink down')}),e=>e===original);
});
test('redirects encode validation/storage errors without retaining query strings',()=>{
 for(const [url,status] of [['/help/tickets?created=storage',503],['/help/tickets?created=image',400],['/login',401],['/help/tickets/1?created=1',303]])assert.equal(operationOutcome(new Response(null,{status:303,headers:{location:url}})),status);
});
test('alerts trigger at exact thresholds with explicit owners; do not claim empty signals healthy',()=>{
 assert.deepEqual(operationAlerts([{event:'ticket',failures:4,denied:9}]),[]);
 assert.equal(operationAlerts([{event:'ticket',failures:5,denied:10}]).length,2);
 for(const event of ['backup','payment','integrity'])assert.equal(operationAlerts([{event,failures:1,denied:0}]).length,1);
});
