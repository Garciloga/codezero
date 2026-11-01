import test from 'node:test';
import assert from 'node:assert/strict';
import {runModuleRoutes} from '../lib/qa-master/module-routes.mjs';
import {QA_MODULES} from '../lib/qa-master/catalog.mjs';
const actor={page:{locator:()=>({count:async()=>1}),getByRole:()=>({count:async()=>1})}};
const orgA='11111111-1111-4111-8111-111111111111';
test('every catalogued module executes its real route list and retains stateful debt',async()=>{
 let calls=0;
 const results=await runModuleRoutes({person:()=>actor,orgA,visit:async(_,path)=>{
  calls++;
  const denied=path==='/admin';
  return {status:denied?403:200,path:new URL(path,'https://qa.invalid').pathname};
 }});
 assert.equal(results.length,QA_MODULES.length);
 assert.equal(calls,QA_MODULES.reduce((n,m)=>n+m.journeys.length+m.journeys.filter(j=>j.expect==='allow'&&j.path.includes('{orgA}')).length,0));
 assert.ok(results.every(m=>m.statefulCertified===false));
 assert.equal(results.find(m=>m.module==='finanzas').status,'FAIL');
});
test('unexpected redirects and unavailable requests cannot pass a negative access test',async()=>{
 const results=await runModuleRoutes({person:()=>actor,orgA,visit:async()=>({status:200,path:'/unrelated'})});
 assert.equal(results.find(m=>m.module==='acceso').status,'FAIL');
 const blocked=await runModuleRoutes({person:()=>actor,orgA,visit:async()=>{throw Error('private detail');}});
 assert.ok(blocked.every(m=>m.status==='BLOCKED'));
 assert.ok(!JSON.stringify(blocked).includes('private detail'));
});
