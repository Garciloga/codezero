import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const root=new URL('../',import.meta.url);
const ACTOR='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const verified={id:ACTOR,email_confirmed_at:'2026-10-16T12:00:00Z',is_anonymous:false};
const pages=[
  'app/identity-access/organizations/page.tsx',
  'app/identity-access/organizations/[organizationId]/memberships/page.tsx',
  'app/identity-access/organizations/[organizationId]/invitations/page.tsx',
];
function harness(file,{user=verified,dataNull=false,error=null,enabled=true,readStatus=200}={}) {
  const source=readFileSync(new URL(file,root),'utf8');
  const compiled=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,
  }});
  assert.deepEqual(compiled.diagnostics??[],[]);
  const calls={auth:0,read:0,client:0,cookieRead:0,orgId:null};
  const client={auth:{getUser:async()=>{calls.auth++;return {data:dataNull?null:{user},error};}}};
  const links=[];
  const exports={};
  function stop(kind){const exception=new Error(kind);exception.kind=kind;throw exception;}
  new Function('require','exports',compiled.outputText)(name=>{
    if(name==='next/link')return {default:function Link(){}};
    if(name==='next/navigation')return {redirect:()=>stop('redirect'),notFound:()=>stop('notFound')};
    if(name==='next/headers')return {cookies:async()=>{calls.cookieRead++;return {get:()=>undefined}}};
    if(name==='react/jsx-runtime')return {jsx:(tag,props)=>({tag,props}),jsxs:(tag,props)=>({tag,props})};
    if(name.includes('supabase-server'))return {createServerSupabase:async()=>{calls.client++;return client}};
    if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
    if(name.includes('organization-selection'))return {ORGANIZATION_CONTEXT_COOKIE:'codezero_organization',
      readOwnOrganizations:async(c,actor)=>{calls.read++;assert.equal(c,client);assert.equal(actor,ACTOR);
        return {status:readStatus,organizations:[{id:ORG,name:'Company A',role:'owner'}]};}};
    if(name.includes('member-directory'))return {readManageableMemberships:async(c,actor,org)=>{calls.read++;
      assert.equal(c,client);assert.equal(actor,ACTOR);calls.orgId=org;
      return {status:readStatus,body:{organizationName:'Company A',actorRole:'owner',actorId:ACTOR,members:[]}};}};
    if(name.includes('invitation-admin'))return {readPendingInvitations:async(c,actor,org)=>{calls.read++;
      assert.equal(c,client);assert.equal(actor,ACTOR);calls.orgId=org;
      return {status:readStatus,organizationName:'Company A',invitations:[]};}};
    if(name.includes('membership-editor'))return {default:function MembershipEditor(){}};
    throw Error('unexpected import '+name);
  },exports);
  return {Page:exports.default,calls,links};
}
const props={params:Promise.resolve({organizationId:ORG}),searchParams:Promise.resolve({revocada:'1',seleccionada:'1'})};

test('three corporate SSR pages redirect before RLS reads on missing Auth data',async()=>{
  for(const file of pages){
    for(const opts of [{user:null},{dataNull:true},{error:{message:'expired'}}]){
      const {Page,calls}=harness(file,opts);
      await assert.rejects(Page(props),e=>e.kind==='redirect');
      assert.equal(calls.auth,1,file);
      assert.equal(calls.read,0,file);
      assert.equal(calls.cookieRead,0,file);
    }
  }
});
test('three pages deny anonymous and unconfirmed identities before business data reads',async()=>{
  for(const file of pages){
    for(const user of [{id:ACTOR,email_confirmed_at:null},{id:ACTOR},{...verified,is_anonymous:true}]){
      const {Page,calls}=harness(file,{user});
      await assert.rejects(Page(props),e=>e.kind==='redirect');
      assert.equal(calls.read,0,file);
      assert.equal(calls.cookieRead,0,file);
    }
  }
});
test('three pages never query authentication if workspace is unavailable',async()=>{
  for(const file of pages){
    const {Page,calls}=harness(file,{enabled:false});
    await assert.rejects(Page(props),e=>e.kind==='notFound');
    assert.equal(calls.client,0);
    assert.equal(calls.read,0);
  }
});
test('verified permanent identity reaches only tenant-scoped reader of each SSR page',async()=>{
  for(const file of pages){
    const {Page,calls}=harness(file);
    const view=await Page(props);
    assert.ok(view);
    assert.equal(calls.read,1,file);
    assert.equal(calls.auth,1,file);
    if(file.includes('[organizationId]'))assert.equal(calls.orgId,ORG,file);
  }
});
test('unavailable tenant data never renders a corporate directory',async()=>{
  for(const file of pages){
    const {Page,calls}=harness(file,{readStatus:403});
    await assert.rejects(Page(props),e=>['notFound','redirect'].includes(e.kind));
    assert.equal(calls.read,1,file);
  }
});
