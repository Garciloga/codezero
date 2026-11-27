import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import {randomUUID} from 'node:crypto';
import * as feedbackModule from '../lib/harkat/commercial-send-feedback.mjs';
import {nextCommercialRecipient} from '../lib/harkat/commercial-next-recipient.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const actor='10000000-0000-4000-8000-000000000001',account='10000000-0000-4000-8000-000000000002';
const nonce='10000000-0000-4000-8000-000000000003',campaign='10000000-0000-4000-8000-000000000004';
const email='ready@example.test';
function compile(path,modules,env={},log=console){
 const exports={};const code=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,require:key=>{
  const value=Object.entries(modules).find(([name])=>key.endsWith(name));if(!value)throw Error('Unexpected dependency '+key);return value[1];
 },process:{env},Request,Response,URL,FormData,Date,console:log},{filename:path});return exports;
}
// Rediseño fase 3: los formularios usan el botón real de app/ui (compilado aquí, sin stubs).
function uiModules(){
 const icons=compile('app/ui/icons.tsx',{'react/jsx-runtime':jsxRuntime});
 const button=compile('app/ui/button.tsx',{'react/jsx-runtime':jsxRuntime,'next/link':(props)=>React.createElement('a',props),'/icons':icons});
 return {'/ui/button':button,'/ui/select':{Select:()=>{throw Error('Select no se renderiza en estos casos')}}};
}
const env={HARKAT_BULK_QUEUE_ENABLED:'1',HARKAT_BULK_SEND_ENABLED:'1',HARKAT_EMAIL_SEND_MODE:'resend',HARKAT_EMAIL_SENDING_APPROVED:'1',HARKAT_RESEND_API_KEY:'synthetic',HARKAT_UNSUBSCRIBE_SECRET:'synthetic',NEXT_PUBLIC_APP_URL:'https://garciloga.test'};
function route({owner=true,eligible=true,flags=env,selectionError=false,diagnostic={contacts:1,missingConsent:0}}={}){
 const calls=[];const logs=[];const requests=new Set();
 const modules={
  'node:crypto':{randomUUID},
  '/commercial-send-feedback.mjs':feedbackModule,
  'next/server':{NextResponse:{json:(data,options={})=>new Response(JSON.stringify(data),{...options,headers:{...options.headers,'Content-Type':'application/json'}}),redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}},
  '/operations-server':{operationsStaff:async()=>owner?{user:{id:actor},profile:{role:'owner'}}:null},
  '/support-session':{supportSession:async()=>false},
  '/security':{isTrustedBrowserRequest:r=>r.headers.get('origin')==='https://garciloga.test'},
  '/bounded-form':{boundedForm:r=>r.formData()},
  '/workspace-sandbox':{isUuid:x=>/^[0-9a-f-]{36}$/.test(x)},
  '/rate-limit':{consumeRateLimit:async key=>{if(!key.startsWith('harkat-commercial-click:'))return {allowed:true};if(requests.has(key))return {allowed:false};requests.add(key);return {allowed:true};}},
  '/commercial-next-recipient-server':{selectNextCommercialRecipient:async()=>{calls.push(['select']);if(selectionError)throw Error('unavailable');return {recipient:eligible?{account_id:account,email}:null,diagnostic};}},
  '/commercial-template-server':{prepareCommercialTemplate:async(...args)=>{calls.push(['prepare',...args]);return {id:campaign,status:'draft'};},queueCommercialTemplate:async(...args)=>{calls.push(['queue',...args]);}},
  '/communications-delivery-server':{processHarkatEmailBatch:async scope=>{calls.push(['dispatch',scope]);return {accepted:1};}}
 };
 return {...compile('app/api/admin/crm/comunicaciones/template/route.ts',modules,{...flags},{info:(...args)=>logs.push(args),warn:(...args)=>logs.push(args)}),calls,logs};
}
function request(overrides={},origin='https://garciloga.test',json=false){
 const form=new FormData();const values={action:'send_next',request_id:nonce,request_day:new Date().toISOString().slice(0,10),...overrides};
 for(const [key,value] of Object.entries(values))form.set(key,value);
 return new Request('https://garciloga.test/api/admin/crm/comunicaciones/template',{method:'POST',headers:{origin,...(json?{Accept:'application/json'}:{})},body:form});
}
test('automatic picker skips absent records, paused accounts and previous/uncertain reservations',()=>{
 const contacts=[{account_id:'p',email:'a@x.test'},{account_id:'a',email:'c@x.test'},{account_id:'b',email:'b@x.test'},{account_id:'missing',email:'0@x.test'}];
 const accounts=[{id:'p',stage:'on_hold'},{id:'a',stage:'lead'},{id:'b',stage:'contacting'}];
 assert.equal(nextCommercialRecipient(contacts,accounts,[' B@X.TEST ']).account_id,'a');
 assert.equal(nextCommercialRecipient([],accounts),null);
 assert.equal(nextCommercialRecipient(contacts,accounts,['b@x.test','c@x.test']),null);
});
test('selection ordering is stable and returns exactly one contact without modifying input',()=>{
 const contacts=[{account_id:'b',email:'same@x.test'},{account_id:'a',email:'same@x.test'}];const original=JSON.stringify(contacts);
 assert.equal(nextCommercialRecipient(contacts,[{id:'a',stage:'lead'},{id:'b',stage:'lead'}]).account_id,'a');assert.equal(JSON.stringify(contacts),original);
});
test('one owner click selects, prepares and dispatches only its selected campaign',async()=>{
 const r=route();const response=await r.POST(request());assert.equal(response.status,303);assert.match(response.headers.get('location'),/commercial_accepted/);
 assert.deepEqual(JSON.parse(JSON.stringify(r.calls)),[['select'],['prepare',actor,account,email],['queue',actor,campaign,email],['dispatch',{campaignId:campaign,actorId:actor}]]);
});
test('replayed POST does not select or send a second contact',async()=>{
 const r=route();await r.POST(request());const again=await r.POST(request());assert.match(again.headers.get('location'),/commercial_repeated/);assert.equal(r.calls.filter(c=>c[0]==='dispatch').length,1);assert.equal(r.calls.filter(c=>c[0]==='select').length,1);
});
test('expired click cannot cross a rate-limit day boundary and select another person',async()=>{
 const r=route();const response=await r.POST(request({request_day:'2000-01-01'}));assert.match(response.headers.get('location'),/commercial_expired/);assert.equal(r.calls.length,0);
});
test('no eligible contact is an explicit no-send outcome',async()=>{
 const r=route({eligible:false});const response=await r.POST(request());assert.match(response.headers.get('location'),/commercial_none/);assert.deepEqual(r.calls.map(c=>c[0]),['select']);
});
test('missing contacts and missing consent produce distinct actionable no-send outcomes',async()=>{
 for(const [diagnostic,result] of [[{contacts:0,missingConsent:0},'commercial_no_contacts'],[{contacts:3,missingConsent:3},'commercial_no_consent']]){
  const r=route({eligible:false,diagnostic});const response=await r.POST(request());assert.ok(response.headers.get('location').includes(result));assert.deepEqual(r.calls.map(c=>c[0]),['select']);
 }
});
test('selection failure stops before preparation and dispatch',async()=>{
 const r=route({selectionError:true});const response=await r.POST(request());assert.match(response.headers.get('location'),/commercial_selection_unavailable/);assert.deepEqual(r.calls.map(c=>c[0]),['select']);
});
test('missing owner, wrong origin, malformed request and disabled delivery cannot select anyone',async()=>{
 for(const [options,req,expected] of [[{owner:false},request(),404],[{},request({},'https://other.test'),403],[{},request({request_id:'bad'}),400],[{flags:{...env,HARKAT_BULK_SEND_ENABLED:'0'}},request(),303]]){
  const r=route(options);const response=await r.POST(req);assert.equal(response.status,expected);assert.equal(r.calls.length,0);
 }
});
test('manual recipient workflow continues to address only the chosen contact',async()=>{
 const r=route();const response=await r.POST(request({action:'send',account_id:account,email}));assert.match(response.headers.get('location'),/commercial_accepted/);assert.equal(r.calls.filter(c=>c[0]==='select').length,0);
});
test('automatic button is visible without account or contacts; contactless manual button stays visible disabled',()=>{
 const jsx=React.createElement;const reactModules={'react':React,'/commercial-send-feedback.mjs':feedbackModule,'react/jsx-runtime':jsxRuntime,'react-dom':{useFormStatus:()=>({pending:false})},...uiModules()};
 // JSX runtime takes a props object, while createElement's children are already in props.
 const automatic=compile('app/admin/crm/commercial-next-form.tsx',reactModules).default;
 const html=renderToStaticMarkup(jsx(automatic,{requestId:nonce,requestDay:'2026-11-17',ready:true}));assert.match(html,/Enviar al siguiente prospecto/);assert.match(html,/<input[^>]*name="action"[^>]*value="send_next"/);assert.match(html,/<button[^>]*type="submit"/);assert.doesNotMatch(html,/<select/);
 const manual=compile('app/admin/crm/commercial-template-form.tsx',reactModules).default;
 const empty=renderToStaticMarkup(jsx(manual,{accountId:account,contacts:[]}));assert.match(empty,/Enviar presentación comercial con dossier/);assert.match(empty,/disabled=""/);assert.match(empty,/no tiene correo/);
});


test('JSON no-consent response stays on the page, returns a new token and performs no preparation',async()=>{
 const r=route({eligible:false,diagnostic:{contacts:1102,missingConsent:1102,companiesWithLanguage:0}});
 const response=await r.POST(request({},'https://garciloga.test',true));const body=await response.json();
 assert.equal(response.status,200);assert.equal(response.headers.get('location'),null);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(body.code,'commercial_no_consent');assert.match(body.message,/No se envió/);assert.notEqual(body.nextRequestId,nonce);
 assert.equal(body.diagnostic.companiesWithLanguage,0);assert.deepEqual(r.calls.map(c=>c[0]),['select']);assert.ok(!JSON.stringify(r.logs).includes(email));
});
test('native no-consent redirect targets the card that now contains the feedback',async()=>{
 const r=route({eligible:false,diagnostic:{contacts:1,missingConsent:1}});const response=await r.POST(request());
 assert.equal(new URL(response.headers.get('location')).hash,'#envio-comercial');
 const reactModules={'react':React,'react/jsx-runtime':jsxRuntime,'/commercial-send-feedback.mjs':feedbackModule,...uiModules()};
 const form=compile('app/admin/crm/commercial-next-form.tsx',reactModules).default;
 const html=renderToStaticMarkup(React.createElement(form,{requestId:nonce,requestDay:'2026-11-17',ready:false,blockedCode:'commercial_no_consent',initialCode:'commercial_no_consent',initialDiagnostics:{contacts:1102,missingConsent:1102,companiesWithLanguage:0}}));
 assert.match(html,/id="envio-comercial"/);assert.match(html,/No se envió ningún correo/);assert.match(html,/1102/);assert.match(html,/disabled=""/);
 assert.ok(html.indexOf('No se envió ningún correo')<html.indexOf('Enviar al siguiente prospecto'));
});
test('JSON accepted response exposes only confirmed status and its canonical campaign link',async()=>{
 const r=route();const response=await r.POST(request({},'https://garciloga.test',true));const body=await response.json();
 assert.equal(body.code,'commercial_accepted');assert.equal(body.campaignId,campaign);assert.equal(r.calls.filter(c=>c[0]==='dispatch').length,1);
});
test('configuration fails closed for production without the dedicated sender key',()=>{
 assert.equal(feedbackModule.commercialSendingConfigured({...env,VERCEL_ENV:'production',HARKAT_RESEND_API_KEY:'',RESEND_API_KEY:'synthetic'}),false);
});
test('permitted contacts without geography are distinct from contacts requiring consent',()=>{
 assert.equal(feedbackModule.commercialNoRecipientCode({contacts:1,missingConsent:0,eligible:0,allowedBeforeLanguage:1,unidentifiedCountry:1}),'commercial_language_missing');
 assert.equal(feedbackModule.commercialNoRecipientCode({contacts:1,missingConsent:0,eligible:0,allowedBeforeLanguage:1,unidentifiedCountry:0}),'commercial_no_spanish');
});
