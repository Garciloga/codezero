import test from 'node:test';
import assert from 'node:assert/strict';
import {readJourney,writeAndRead} from '../lib/detroid/client.ts';
import {journey} from '../lib/detroid/retrospective.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const input={action:'submit',id:'attempt-1',revision:0,command:{requestId:'stable-request',node:'request',choice:'promise',reason:'He considerado los riesgos y beneficios.',confidence:60,assistance:'independent'}};
const saved={id:input.id,revision:1,company:'Horizonte',...journey(FIRST_CHAPTER,[input.command])};
test('ambiguous network failure retries the exact command and confirms only from readback',async()=>{
 const bodies=[];let failed=true;
 const fetcher=async(url,init)=>{
  if(init.method==='POST'){bodies.push(init.body);if(failed){failed=false;throw Error('connection lost after commit');}return Response.json({});}
  assert.equal(init.cache,'no-store');assert.equal(init.credentials,'same-origin');assert.ok(url.includes('locale=en'));return Response.json(saved);
 };
 await assert.rejects(writeAndRead(input,'en',undefined,fetcher));
 assert.deepEqual(await writeAndRead(input,'en',undefined,fetcher),saved);
 assert.equal(bodies.length,2);assert.equal(bodies[0],bodies[1]);
 assert.equal(JSON.parse(bodies[1]).command.requestId,'stable-request');
});
test('lost create acknowledgment recovers an existing owned attempt without creating another ID',async()=>{
 const calls=[];
 const result=await writeAndRead({action:'start',id:input.id,company:'Horizonte'},'es',undefined,async(url,init)=>{
  calls.push(url);return init.method==='POST'?Response.json({error:'ATTEMPT_EXISTS'},{status:409}):Response.json(saved);
 });
 assert.equal(result.id,input.id);assert.equal(calls.length,2);
});
test('conflicts require reload; access loss, validation and temporary errors are distinct',async()=>{
 for(const [status,problem] of [[409,'conflict'],[401,'access'],[403,'access'],[404,'access'],[400,'invalid'],[429,'retry'],[503,'retry']]){
  let calls=0;
  await assert.rejects(writeAndRead(input,'es',undefined,async()=>{calls++;return Response.json({}, {status});}),error=>error.problem===problem);
  assert.equal(calls,1);
 }
});
test('successful mutation with failed readback is not presented as confirmed save',async()=>{
 let calls=0;await assert.rejects(writeAndRead(input,'es',undefined,async()=>++calls===1?Response.json({}):Response.json({error:'busy'},{status:503})),error=>error.problem==='retry');
 assert.equal(calls,2);
 await assert.rejects(readJourney(input.id,'es',undefined,async()=>Response.json({...saved,id:'other-attempt'})),error=>error.problem==='retry');
});
