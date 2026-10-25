import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {parseStudyEvents} from '../lib/mobile-study.ts';
const actor='00000000-0000-4000-8000-000000000001';
const event={id:'00000000-0000-4000-8000-000000000002',kind:'reflection',scope:'personal',day:'2026-10-25',at:1792886400000,body:{text:'Retained'}};
let active=true,received=[],fail=false;
const snapshot={revision:0,settings:{},days:{},microAnswers:[],checkpoints:[]};
const session={user:{id:actor},supabase:{rpc:async()=>({data:snapshot,error:null})}};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
globalThis.__studyHttp={parseStudyEvents,reply,mobileToolboxPaused:()=>false,workspaceUser:async()=>active?session:null,
 mobileJson:async req=>req.headers.get('origin')!=='https://garciloga.test'?{error:reply({},403)}:!active?{error:reply({},401)}:{session,body:await req.json()},
 createAdminSupabase:()=>({rpc:async(name,args)=>{received.push({name,args});return fail?{error:{message:'REQUEST_CONFLICT'}}:{data:[{id:event.id,outcome:'applied'}],error:null}}})};
const source=readFileSync(new URL('../app/api/mobile/engagement/state/route.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
const js=ts.transpile(`const {${Object.keys(globalThis.__studyHttp).join(',')}}=globalThis.__studyHttp;\n`+source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
const route=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const post=(body,origin='https://garciloga.test')=>route.POST(new Request(origin+'/api/mobile/engagement/state',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
test('account journal HTTP validates actor, origin, strict events and acknowledges exact server receipts',async()=>{
 const body={accountId:actor,events:[event]};
 assert.equal((await post(body,'https://evil.test')).status,403);
 assert.equal((await post({...body,accountId:event.id})).status,403);
 assert.equal((await post({...body,events:[{...event,userId:actor}]})).status,400);
 assert.equal((await post(null)).status,400);assert.equal(received.length,0);
 const saved=await post(body);assert.equal(saved.status,200);assert.equal(saved.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(await saved.json(),{results:[{id:event.id,outcome:'applied'}],account:snapshot});
 assert.deepEqual(received[0],{name:'mobile_study_apply',args:{p_actor:actor,p_events:[event]}});
 fail=true;assert.equal((await post(body)).status,409);
 active=false;assert.equal((await post(body)).status,401);
 assert.equal((await route.GET(new Request('https://garciloga.test/api/mobile/engagement/state'))).status,401);
 delete globalThis.__studyHttp;
});
