import test from 'node:test';
import assert from 'node:assert/strict';
import {safeTrainingLocation,sendTrainingForm,trainingSavedResponse} from '../lib/training-form.ts';
const action='/api/role-training',review=action+'/review';
const form=()=>{const f=new FormData();f.set('draft','Mi respuesta que debe conservarse');f.set('request_id','same-request');return f;};
test('saved learner stays at submitted activity, route and team; native forms keep 303',async()=>{
 const location='/role-training?result=submitted&organization_id=team&activity=cs-renewal#cs-renewal';
 const json=trainingSavedResponse(new Request('https://fixture.test/api/role-training',{headers:{accept:'application/json'}}),location);
 assert.deepEqual(await json.json(),{redirectTo:location});const native=trainingSavedResponse(new Request('https://fixture.test/api/role-training'),location);
 assert.equal(native.status,303);assert.equal(native.headers.get('location'),'https://fixture.test'+location);
});
test('successful HTTP request preserves exact form and uses same-origin JSON protocol',async()=>{
 const body=form();let count=0;const result=await sendTrainingForm(action,body,async(url,init)=>{count++;assert.equal(url,action);assert.equal(init.body,body);assert.equal(init.credentials,'same-origin');assert.equal(init.redirect,'error');assert.equal(init.headers.accept,'application/json');return Response.json({redirectTo:'/role-training?activity=cs-renewal#cs-renewal'});});
 assert.equal(result.status,'redirect');assert.equal(count,1);assert.equal(body.get('draft'),'Mi respuesta que debe conservarse');
});
test('only local training pages are accepted as navigation destinations',()=>{
 for(const bad of ['https://attacker.test','//attacker.test','/\\attacker.test','/login','javascript:alert(1)','/role-training\n','/role-training/../admin','/role-training%2freview',null,{}])assert.equal(safeTrainingLocation(bad),null);
 assert.equal(safeTrainingLocation('/role-training/review?result=saved'),'/role-training/review?result=saved');
});
test('HTTP failures retain text and request identity; provider detail is never shown',async()=>{
 for(const status of [400,401,403,409,413,429,500]){
  const body=form();const r=await sendTrainingForm(action,body,async()=>Response.json({error:'PRIVATE',detail:'secret database detail'},{status}));assert.equal(r.status,'error');assert.ok(!r.message.includes('secret'));assert.equal(body.get('request_id'),'same-request');assert.equal(body.get('draft'),'Mi respuesta que debe conservarse');
 }
});
test('reviewer configuration error gives a concrete next step without deleting work',async()=>{
 const r=await sendTrainingForm(action,form(),async()=>Response.json({error:'APPROVAL_CONFIG_BLOCKED'},{status:409}));assert.match(r.message,/manager/);assert.match(r.message,/revisores/);
});
test('interrupted learner send is not retried automatically and reuses request ID on explicit retry',async()=>{
 const body=form();let calls=0;const send=async()=>{calls++;throw Error('private transport details');};
 assert.equal((await sendTrainingForm(action,body,send)).status,'error');assert.equal(calls,1);assert.equal(body.get('request_id'),'same-request');assert.equal((await sendTrainingForm(action,body,send)).status,'error');assert.equal(calls,2);
});
test('review saved but snapshot/status pending blocks another review and offers refresh',async()=>{
 for(const error of ['REVIEW_SAVED_STATUS_PENDING','REVIEW_SAVED_SNAPSHOT_PENDING']){const r=await sendTrainingForm(review,form(),async()=>Response.json({error},{status:503}));assert.equal(r.status,'saved');assert.match(r.message,/no vuelvas a enviar/);}
});
test('uncertain manager outcome never encourages a duplicate review',async()=>{
 for(const send of [async()=>{throw Error('network');},async()=>new Response('bad gateway',{status:502}),async()=>Response.json({redirectTo:'//attacker.test'})]){const r=await sendTrainingForm(review,form(),send);assert.equal(r.status,'uncertain');assert.match(r.message,/otra pestaña/);}
});
test('HTML login responses and invalid success JSON cannot masquerade as saved',async()=>{
 for(const response of [new Response('<html>Login</html>'),Response.json({}),Response.json({redirectTo:'/admin'})])assert.equal((await sendTrainingForm(action,form(),async()=>response)).status,'error');
});
test('no form content is sent to other endpoints',async()=>{
 assert.equal((await sendTrainingForm('https://attacker.test',form(),async()=>{throw Error('must not send');})).status,'error');
});
