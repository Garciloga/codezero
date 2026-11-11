import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createClient} from '@supabase/supabase-js';
const bundle=await build({entryPoints:['lib/crm-account-activities.ts'],bundle:true,write:false,platform:'node',format:'cjs',external:['server-only']});
const module={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(()=>({}),module,module.exports);
const {loadCrmAccountActivities}=module.exports;
const account='00000000-0000-4000-8000-000000000007';
test('real Supabase client sends one account-scoped ordered bounded GET; empty and failures remain distinct',async()=>{
 let mode='ok';const requests=[];
 const client=createClient('https://fixture.supabase.co','fixture-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,options)=>{
  requests.push({url:new URL(url),method:options.method});
  if(mode==='throw')throw Error('network unavailable');
  if(mode==='error')return new Response(JSON.stringify({message:'unavailable'}),{status:503});
  const rows=mode==='empty'?[]:[{id:'event',account_id:mode==='foreign'?'other':account,kind:'note',body:'Seguimiento propio',created_at:'2026-11-01T00:00:00Z'}];
  return new Response(JSON.stringify(rows),{headers:{'Content-Type':'application/json'}});
 }}});
 assert.equal((await loadCrmAccountActivities(client,account))[0].body,'Seguimiento propio');
 assert.equal(requests.length,1);const r=requests[0];assert.equal(r.method,'GET');assert.equal(r.url.pathname,'/rest/v1/crm_activities');assert.equal(r.url.searchParams.get('account_id'),'eq.'+account);assert.equal(r.url.searchParams.get('order'),'created_at.desc,id.desc');assert.equal(r.url.searchParams.get('limit'),'40');
 mode='empty';assert.deepEqual(await loadCrmAccountActivities(client,account),[]);
 for(const value of ['error','throw','foreign']){mode=value;assert.equal(await loadCrmAccountActivities(client,account),null);}
 mode='ok';assert.equal((await loadCrmAccountActivities(client,account)).length,1,'retry reads again without a shared failure cache');
});
