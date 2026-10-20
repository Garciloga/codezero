import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const org='00000000-0000-4000-8000-000000000001';
const member={user_id:'00000000-0000-4000-8000-000000000002',display_name:'QA employee <script>',role:'learner',active:true};
let enabled,manager,roster,managers,history,queries;
function reset(){enabled=true;manager=true;queries=[];roster={data:[member,{...member,user_id:'00000000-0000-4000-8000-000000000003',display_name:'QA inactive',active:false}],count:2,error:null};managers={data:[],count:0,error:null};history={data:[],error:null};}
const database={from:table=>{const query={table,filters:[],range:null};queries.push(query);const chain={select(){return chain;},eq(k,v){query.filters.push([k,v]);return chain;},order(){return chain;},range(a,b){query.range=[a,b];return chain;},in(){return chain;},limit(){return chain;},then(resolve){return Promise.resolve(table==='organization_audit_log'?history:query.range?roster:managers).then(resolve);}};return chain;}};
globalThis.__lifecyclePageQA={React,Link:({href,children,...props})=>React.createElement('a',{href,...props},children),
 notFound:()=>{throw Error('NOT_FOUND');},redirect:path=>{throw Error('REDIRECT:'+path);},companyContext:async()=>({manager,company:{name:'QA Company'},supabase:database}),createAdminSupabase:()=>{queries.push({privileged:true});return database;},workspaceSandboxEnabled:()=>enabled,LocalizedContent:({children})=>children};
const source=readFileSync(new URL('../app/teams/[organizationId]/lifecycle/page.tsx',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.React}}).outputText;
const page=await import('data:text/javascript;base64,'+Buffer.from('const {'+Object.keys(globalThis.__lifecyclePageQA).join(',')+'}=globalThis.__lifecyclePageQA;\n'+js).toString('base64'));
async function render(query={}){return renderToStaticMarkup(await page.default({params:Promise.resolve({organizationId:org}),searchParams:Promise.resolve(query)}));}
test('disabled QA module does not create privileged client',async()=>{reset();enabled=false;await assert.rejects(()=>render(),/NOT_FOUND/);assert.equal(queries.length,0);});
test('nonmanager cannot load active or inactive roster',async()=>{reset();manager=false;await assert.rejects(()=>render(),/NOT_FOUND/);assert.equal(queries.length,0);});
test('malformed pagination redirects before querying roster',async()=>{reset();await assert.rejects(()=>render({page:'-1'}),/REDIRECT:/);assert.equal(queries.length,0);});
test('all queries bind the exact authorized tenant and roster is paginated',async()=>{reset();await render();for(const q of queries.filter(q=>q.table))assert.ok(q.filters.some(([k,v])=>k==='organization_id'&&v===org));assert.deepEqual(queries.find(q=>q.range).range,[0,24]);});
test('inactive rows offer reactivation while active rows offer offboarding',async()=>{reset();const html=await render();assert.match(html,/value="offboard"/);assert.match(html,/value="reactivate"/);assert.match(html,/Motivo administrativo/);assert.match(html,/minLength="3"/);assert.match(html,/QA employee &lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 if(process.env.GARCILOGA_LIFECYCLE_PREVIEW_PATH)writeFileSync(process.env.GARCILOGA_LIFECYCLE_PREVIEW_PATH,'<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QA lifecycle component</title><link rel="stylesheet" href="/app/globals.css"><link rel="stylesheet" href="/app/motion-quality.css"><link rel="stylesheet" href="/app/workspace-layout.css"></head><body>'+html+'</body></html>');
});
test('roster error prevents rendering mutation controls',async()=>{reset();roster.error={message:'private'};await assert.rejects(()=>render(),/COMPANY_DATA_UNAVAILABLE/);});
test('partial manager list prevents rendering mutation controls',async()=>{reset();managers.count=2;await assert.rejects(()=>render(),/COMPANY_DATA_UNAVAILABLE/);});
test('partial roster prevents rendering mutation controls',async()=>{reset();roster.count=3;await assert.rejects(()=>render(),/COMPANY_DATA_UNAVAILABLE/);});
test('history error fails closed',async()=>{reset();history.error={};await assert.rejects(()=>render(),/COMPANY_DATA_UNAVAILABLE/);});
test('out of range page redirects to real final page',async()=>{reset();await assert.rejects(()=>render({page:'2'}),new RegExp('REDIRECT:/teams/'+org+'/lifecycle\\?page=1'));});
test('success and failure feedback have accessible roles',async()=>{reset();assert.match(await render({result:'saved'}),/role="status"/);assert.match(await render({result:'failed'}),/role="alert"/);});
