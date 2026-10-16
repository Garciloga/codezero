import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isSameOriginMutation} from '../lib/identity-access/session-security.mjs';
import {authorizeOrganizationSelection, ORGANIZATION_CONTEXT_COOKIE} from '../lib/identity-access/organization-selection.mjs';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const file=new URL('../app/api/identity-access/organizations/select/route.ts',import.meta.url);
const compiled=ts.transpileModule(readFileSync(file,'utf8'),{reportDiagnostics:true,
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual(compiled.diagnostics??[],[]);
const USER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTHER='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
function mockClient({profileStatus='active',membership=true,activeOrg=true,user=true}={}){
 const rows={profiles:[{id:USER,status:profileStatus}],organization_memberships:membership?[{organization_id:ORG,user_id:USER,role:'learner',active:true}]:[],organizations:[{id:ORG,name:'Empresa Activa',active:activeOrg}]};
 return {auth:{getUser:async()=>({data:{user:user?{id:USER}:null},error:null})},from(table){
  const where=[];let cap=Infinity;
  const b={select(){return b},eq(k,v){where.push(x=>x[k]===v);return b},in(k,vals){where.push(x=>vals.includes(x[k]));return b},limit(n){cap=n;return b},
    async maybeSingle(){return {data:rows[table].filter(row=>where.every(fn=>fn(row)))[0]??null,error:null}},
    then(resolve,reject){return Promise.resolve({data:rows[table].filter(row=>where.every(fn=>fn(row))).slice(0,cap),error:null}).then(resolve,reject)}};
  return b;
 }};
}
function route(options={}){
 const state={cookies:[],lookupCount:0};
 const client=mockClient(options);
 const exports={};
 const enabled=options.enabled!==false;
 new Function('require','exports',compiled.outputText)(name=>{
  if(name==='next/server')return {NextResponse:{redirect(url,status){const res=new Response(null,{status,headers:{Location:String(url)}});res.cookies={set(...args){state.cookies.push(args)}};return res}}};
  if(name.includes('supabase-server')) return {createServerSupabase:async()=>{state.lookupCount++;return client}};
  if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
  if(name.includes('bounded-form'))return {boundedForm:async(request)=>request.formData()};
  if(name.includes('session-security'))return {isSameOriginMutation};
  if(name.includes('organization-selection'))return {authorizeOrganizationSelection,ORGANIZATION_CONTEXT_COOKIE};
  throw Error('unexpected module '+name);
 },exports);
 return {POST:exports.POST,state};
}
const request=(id=ORG,origin='https://garciloga.example')=>{
 const form=new FormData();if(id!==null)form.set('organization_id',id);
 return new Request('https://garciloga.example/api/identity-access/organizations/select',{
  method:'POST',headers:origin?{Origin:origin}:{},body:form});
};
test('authenticated selection writes only the expected httpOnly scoped cookie and redirects',async()=>{
 const {POST,state}=route();const res=await POST(request());
 assert.equal(res.status,303);assert.equal(res.headers.get('location'),'https://garciloga.example/identity-access/organizations?seleccionada=1');
 assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(state.cookies,[[ORGANIZATION_CONTEXT_COOKIE,ORG,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:2592000}]]);
});
test('cross origin, omitted origin and disabled workspace never query profile nor write cookie',async()=>{
 for(const origin of ['https://evil.example',null]){
  const {POST,state}=route();assert.equal((await POST(request(ORG,origin))).status,403);
  assert.equal(state.lookupCount,0);assert.equal(state.cookies.length,0);
 }
 const {POST,state}=route({enabled:false});assert.equal((await POST(request())).status,404);assert.equal(state.cookies.length,0);
});
test('foreign or malformed org, suspended accounts and inactive membership cannot change context',async()=>{
 for(const [options,id,expected] of [
  [{},OTHER,403],[{},'bad',400],[{membership:false},ORG,403],[{activeOrg:false},ORG,403],
  [{profileStatus:'suspended'},ORG,403],[{user:false},ORG,401]
 ]) {
  const {POST,state}=route(options);
  assert.equal((await POST(request(id))).status,expected);
  assert.equal(state.cookies.length,0);
 }
});
test('duplicate or missing organization IDs are rejected without cookies',async()=>{
 const {POST,state}=route();const missing=await POST(request(null));assert.equal(missing.status,400);
 const form=new FormData();form.append('organization_id',ORG);form.append('organization_id',OTHER);
 const duplicated=new Request('https://garciloga.example/api/identity-access/organizations/select',{
   method:'POST',headers:{Origin:'https://garciloga.example'},body:form});
 assert.equal((await POST(duplicated)).status,400);assert.equal(state.cookies.length,0);
});
test('SSR organizations page uses a native POST form and no user-supplied redirects',()=>{
 const path='app/identity-access/organizations/page.tsx';const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const parsed=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(parsed.parseDiagnostics.length,0);
 assert.match(source,/method="post" action="\/api\/identity-access\/organizations\/select"/);
 assert.match(source,/type="hidden" name="organization_id" value=\{organization.id\}/);
 assert.match(source,/readOwnOrganizations\(supabase,user.id\)/);
});
