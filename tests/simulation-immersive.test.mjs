import test from 'node:test';import assert from 'node:assert/strict';
import {simulationRequest} from '../lib/simulation-save.ts';
import {simulationHistory} from '../lib/simulation-history.ts';
import {SIMULATION_GUIDES} from '../lib/simulation-guide.ts';
import {SIMULATOR_SCENARIOS} from '../lib/situation-simulator.ts';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {loadTs} from './helpers/load-typescript.mjs';
const payload={scenario:'support-export',choices:[1,0,0,0],request_id:'00000000-0000-4000-8000-000000000700'},receipt={id:'stored',correct:3,total:4,replayed:false};
test('strict remounts and rewinds reuse a run promise; explicit retry keeps original choices and request identity',async()=>{
 const requests=new Map(),sent=[];let fail=true;const send=async p=>{sent.push(structuredClone(p));if(fail)throw Error('NETWORK');return receipt;};
 const first=simulationRequest(requests,payload,send);await assert.rejects(first.promise,/NETWORK/);assert.equal(simulationRequest(requests,{...payload,choices:[0,0,0,0]},send),first);assert.equal(sent.length,1);
 fail=false;const retry=simulationRequest(requests,{...payload,choices:[0,0,0,0]},send,true);assert.deepEqual(await retry.promise,receipt);assert.deepEqual(sent,[payload,payload]);assert.equal(simulationRequest(requests,payload,send),retry);
 const next=simulationRequest(requests,{...payload,request_id:'new-run'},send);await next.promise;assert.equal(sent.length,3);
});
test('history excludes foreign users, other activities, unknown keys and malformed scores; projects no answers',()=>{
 const row={id:'a',user_id:'me',activity_kind:'situation_sim',activity_key:'support-export',content_version:'v1',correct:0,total:4,created_at:'2026-10-24T12:00:00Z',answers:['PRIVATE'],feedback:'PRIVATE'};
 const result=simulationHistory([row,{...row,user_id:'other'},{...row,activity_kind:'tool_lab'},{...row,activity_key:'unknown'},{...row,correct:5}], 'me');assert.equal(result.items.length,1);assert.equal(result.items[0].correct,0);assert.ok(!JSON.stringify(result).includes('PRIVATE'));assert.ok(!JSON.stringify(result).includes('user_id'));assert.equal(simulationHistory(Array(30).fill(row),'me').items.length,20);
});
test('every existing scenario has a concrete objective and only canonical related topics',()=>{
 for(const s of SIMULATOR_SCENARIOS){const guide=SIMULATION_GUIDES[s.key];assert.ok(guide.objective.length>50);assert.ok(guide.competencies.length);for(const k of guide.competencies)assert.ok(k in COMPETENCIES);}
});
test('history loader uses signed session and an explicit own/kind filter, with unavailable distinct from empty',async()=>{
 const calls=[],query={select(v){calls.push(['select',v]);return this;},eq(k,v){calls.push([k,v]);return this;},order(){return this;},async limit(v){calls.push(['limit',v]);return {data:[],error:query.error};},error:null};
 const {loadSimulationHistory}=loadTs('lib/simulation-history-server.ts');const session={user:{id:'me'},supabase:{from(table){calls.push(['table',table]);return query;}}};assert.deepEqual(await loadSimulationHistory(session),{available:true,items:[]});assert.ok(calls.some(c=>c[0]==='user_id'&&c[1]==='me'));assert.ok(calls.some(c=>c[0]==='activity_kind'&&c[1]==='situation_sim'));assert.ok(calls.some(c=>c[0]==='limit'&&c[1]===20));assert.ok(!calls.find(c=>c[0]==='select')[1].includes('answers'));
 query.error={message:'Unavailable'};assert.deepEqual(await loadSimulationHistory(session),{available:false,items:[]});
});
function route({enabled=true,trusted=true,session=true,rate=true,error=false}={}){
 const calls=[];const {POST}=loadTs('app/api/simulator/attempt/route.ts',{
  '../../../../lib/situation-simulator':{situationSimulatorEnabled:()=>enabled},
  '../../../../lib/workspace-sandbox':{trustedWorkspaceMutation:()=>trusted,isUuid:v=>typeof v==='string'&&/^[a-f\d-]{36}$/.test(v)},
  '../../../../lib/workspace-server':{workspaceUser:async()=>session?{user:{id:'authenticated-user'}}:null},
  '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:rate})},
  '../../../../lib/admin':{createAdminSupabase:()=>({rpc:(name,args)=>{calls.push({name,args});return {single:async()=>({data:error?null:{id:'saved',correct:args.p_correct,total:args.p_total,answers:args.p_answers},error:error?{}:null})};}})},
 });return {POST,calls};
}
const request=body=>new Request('http://localhost/api/simulator/attempt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('attempt route preserves feature, origin, Auth and rate gates',async()=>{
 for(const [options,status]of [[{enabled:false},404],[{trusted:false},403],[{session:false},401],[{rate:false},429]]){const r=route(options);assert.equal((await r.POST(request(payload))).status,status);assert.equal(r.calls.length,0);}
});
test('attempt route rejects null, arrays, invalid choices and forged score; records the authenticated account only',async()=>{
 const r=route();for(const body of [null,[],{}, {...payload,choices:[99,0,0,0]}])assert.equal((await r.POST(request(body))).status,400);
 const response=await r.POST(request({...payload,user_id:'foreign',score:100,correct:4}));assert.equal(response.status,200);assert.equal(r.calls.length,1);assert.equal(r.calls[0].args.p_user,'authenticated-user');assert.equal(r.calls[0].args.p_org,null);assert.equal(r.calls[0].args.p_correct,3);assert.equal(r.calls[0].args.p_kind,'situation_sim');assert.equal((await response.json()).correct,3);
});
test('attempt persistence failure is explicit and does not return success',async()=>{const r=route({error:true});const response=await r.POST(request(payload));assert.equal(response.status,409);assert.equal((await response.json()).error,'ATTEMPT_SAVE_FAILED');});
