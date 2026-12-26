import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const require=createRequire(import.meta.url);
const org='10000000-0000-4000-8000-000000000001';
const actor='10000000-0000-4000-8000-000000000002';
function compiled(file,mocks){
 const exports={};
 const source=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports',output)(id=>Object.hasOwn(mocks,id)?mocks[id]:require(id),exports);
 return exports;
}
test('Pulse saves through the installed three-argument RPC without enabling an excluded option',async()=>{
 const calls=[];
 const route=compiled('app/api/teams/eco/route.ts',{
  '../../../../lib/admin':{createAdminSupabase:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:null,error:null};}})},
  '../../../../lib/workspace-server':{workspaceUser:async()=>({user:{id:actor}})},
  '../../../../lib/workspace-sandbox':{workspaceEnabled:()=>true,trustedWorkspaceMutation:()=>true,isUuid:x=>/^[a-f0-9-]{36}$/.test(x)},
  '../../../../lib/bounded-form':{boundedForm:req=>req.formData()},
  '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  '../../../../lib/eco/ecosystem':{ecosystemEnabled:()=>true,moduleInfo:()=>({}),errorCode:x=>x},
  '../../../../lib/eco/starter-content':{STARTER_CONTENT:[]},
  '../../../../lib/company-invitation-delivery':{deliverCompanyInvitation:()=>{throw Error('Excluded delivery must not run');}},
 });
 const response=await route.POST(new Request('https://qa.example.invalid/api/teams/eco',{method:'POST',body:new URLSearchParams({organization_id:org,module:'pulse',action:'pulse_prefs',daily_goal:'7',reminder_hour:'9',email_reminder:'on'})}));
 assert.equal(response.status,303);
 assert.equal(new URL(response.headers.get('location')).searchParams.get('done'),'prefs');
 assert.deepEqual(calls,[{name:'eco_pulse_set_preferences',args:{p_actor:actor,p_goal:7,p_hour:9}}]);
});
test('Pulse renders saved preferences against the installed schema without the excluded column',async()=>{
 const selected=[];
 const query=table=>({
  select(columns){selected.push({table,columns});if(columns.split(',').includes('email_reminder'))throw Error('Column does not exist in the deployed schema');return this;},
  eq(){return this;},
  async maybeSingle(){return {data:{daily_goal:7,reminder_hour:9},error:null};},
  then(resolve){resolve({data:[],error:null});},
 });
 const pure=compiled('lib/eco/ecosystem.ts',{});
 const c={user:{id:actor},partner:false,editor:false,manager:false,organization:{name:'Empresa de prueba'},modules:[{key:'pulse',enabled:true,planOk:true}],admin:{from:query}};
 const page=compiled('app/teams/[organizationId]/eco/[module]/page.tsx',{
  'next/link':{default:({children,prefetch,...attrs})=>React.createElement('a',attrs,children)},
  'next/navigation':{notFound:()=>{throw Error('Unexpected notFound');},redirect:()=>{throw Error('Unexpected redirect');}},
  '../../../../components/localization/server':{default:({children})=>children},
  '../../../../../lib/eco/ecosystem':{...pure,ecosystemEnabled:()=>true},
  '../../../../../lib/eco/server':{ecoContext:async()=>c,ecoItems:async()=>[],ownProgress:async()=>new Map()},
  '../ui':{Flash:()=>null},
  '../../../../ui':{Button:({children,variant,...attrs})=>React.createElement('button',attrs,children),Select:()=>null,TextField:()=>null},
  '../../../../design-system/tokens.css':{},
  '../../../../design-system/app-components.css':{},
  '../offline-panel':{default:()=>null},
  '../../../../../lib/workshops':{workshopsEnabled:()=>false},
  '../../../../../lib/supabase-server':{},
 });
 const html=renderToStaticMarkup(await page.default({params:Promise.resolve({organizationId:org,module:'pulse'}),searchParams:Promise.resolve({})}));
 assert.match(html,/name="daily_goal"[^>]*value="7"/);
 assert.match(html,/name="reminder_hour"[^>]*value="9"/);
 assert.doesNotMatch(html,/name="email_reminder"/);
 assert.deepEqual(selected.find(x=>x.table==='eco_pulse_preferences'),{table:'eco_pulse_preferences',columns:'daily_goal,reminder_hour'});
});
