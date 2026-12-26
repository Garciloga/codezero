import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const modules=loadTs('lib/internal-workspaces.ts');
test('unknown and inherited workspace names never resolve',()=>{for(const key of ['constructor','__proto__','finance','unknown'])assert.equal(modules.isWorkspace(key),false);for(const key of ['support','cs','sales','marketing','audit'])assert.equal(modules.isWorkspace(key),true);});
const sessionMocks=(permissions,{enabled=true,staff=true,user={id:'actor'}}={})=>({
 './supabase-server':{getServerUser:async()=>({data:{user}})},
 './internal-access':{getInternalAccess:async()=>({owner:false,staff,permissions:new Set(permissions)})},
 './internal-feature':{internalCenterEnabled:()=>enabled},'./internal-workspaces':modules
});
test('sessions fail closed for guests, disabled feature, nonstaff and wrong roles',async()=>{
 for(const options of [{enabled:false},{staff:false},{user:null}]){const s=loadTs('lib/internal-workspace-server.ts',sessionMocks(['sales.view'],options));assert.equal(await s.workspaceSession('sales'),null);}
 const s=loadTs('lib/internal-workspace-server.ts',sessionMocks(['marketing.view']));assert.equal(await s.workspaceSession('sales'),null);assert.ok(await s.workspaceSession('marketing',true));
});
test('support observers cannot reply; audit is always read only',async()=>{
 const s=loadTs('lib/internal-workspace-server.ts',sessionMocks(['support.view','security.audit']));
 assert.ok(await s.workspaceSession('support'));assert.equal(await s.workspaceSession('support',true),null);
 assert.ok(await s.workspaceSession('audit'));assert.equal(await s.workspaceSession('audit',true),null);
 const writer=loadTs('lib/internal-workspace-server.ts',sessionMocks(['support.view','support.reply']));assert.ok(await writer.workspaceSession('support',true));
});
test('POST rejects CSRF and unauthorized sessions before database writes',async()=>{
 let calls=0;
 const mocks={
 '../../../../../lib/admin':{createAdminSupabase:()=>{calls++;throw Error('unexpected write');}},
 '../../../../../lib/internal-workspace-server':{workspaceSession:async()=>null},
 '../../../../../lib/internal-workspaces':modules,
 '../../../../../lib/security':{isTrustedBrowserRequest:()=>false},
 '../../../../../lib/bounded-form':{boundedForm:async()=>new FormData()},
 '../../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})}
 };
 let route=loadTs('app/api/internal/workspaces/[module]/route.ts',mocks);
 const context={params:Promise.resolve({module:'sales'})};
 assert.equal((await route.POST(new Request('https://example.test',{method:'POST'}),context)).status,403);
 mocks['../../../../../lib/security'].isTrustedBrowserRequest=()=>true;
 route=loadTs('app/api/internal/workspaces/[module]/route.ts',mocks);
 assert.equal((await route.POST(new Request('https://example.test',{method:'POST'}),context)).status,403);
 assert.equal(calls,0);
});
