import test from 'node:test';import assert from 'node:assert/strict';import {loadTs} from './helpers/load-typescript.mjs';
import {parseManagedProduct,moduleLicenseActive,safeModulePath} from '../lib/suite/modules.ts';
const input=(extra={})=>{const f=new FormData();for(const[k,v]of Object.entries({key:'suite_test',label:'Suite test',billing_type:'monthly',entitlement_key:'opportunities',description:'Operative tool',entry_path:'/oportunidades',audience:'both',features:'opportunities',status:'active',...extra}))f.set(k,v);return f;};
test('managed product rejects external paths, duplicate features and malformed input',()=>{
assert.ok(parseManagedProduct(input()));for(const path of ['https://evil.test','//evil.test','/../admin','/foo\\admin'])assert.equal(safeModulePath(path),false);
assert.equal(parseManagedProduct(input({features:'opportunities,opportunities'})),null);assert.equal(parseManagedProduct(input({features:'admin;drop'})),null);
assert.equal(moduleLicenseActive('active',null,'manual'),false);assert.equal(moduleLicenseActive('active',null,'legacy'),true);assert.equal(moduleLicenseActive('active','2000-01-01','manual'),false);assert.equal(moduleLicenseActive('active','2099-01-01','manual'),true);
});
test('real opportunities authorization requires a current paid add-on or enterprise access',async()=>{
const calls=[];let row=null;const db={from:table=>{const b={select:()=>b,eq:(...args)=>{calls.push([table,...args]);return b;},maybeSingle:async()=>({data:row,error:null})};return b;}};
const {hasOpportunitiesAccess}=loadTs('lib/opportunities-server.ts',{'./admin':{createAdminSupabase:()=>db}});
const session={user:{id:'verified-actor'},profile:{status:'active',plan_name:'free',role:'student'}};
row={status:'active',paid_until:'2099-01-01'};assert.equal(await hasOpportunitiesAccess(session),true);assert.deepEqual(calls,[['account_addons','user_id','verified-actor'],['account_addons','addon_key','opportunities']]);
for(const denied of [null,{status:'active',paid_until:null},{status:'active',paid_until:'2000-01-01'},{status:'canceled',paid_until:'2099-01-01'}]){row=denied;assert.equal(await hasOpportunitiesAccess(session),false);}
assert.equal(await hasOpportunitiesAccess(session),false);const n=calls.length;assert.equal(await hasOpportunitiesAccess({...session,profile:{...session.profile,plan_name:'enterprise'}}),true);assert.equal(calls.length,n);
assert.equal(await hasOpportunitiesAccess({...session,profile:{...session.profile,status:'blocked'}}),false);
});
test('module endpoint binds actor to session and enforces owner, tenant, CSRF and read-only support checks',async()=>{
let user={id:'00000000-0000-4000-8000-000000000001'},owner=true,manager=true,support=false;const calls=[];
const {GET,POST}=loadTs('app/api/suite/modules/route.ts',{
 '../../../../lib/supabase-server':{getServerUser:async()=>({data:{user}})},'../../../../lib/admin':{createAdminSupabase:()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:true,error:null};}}),requireOwner:async()=>{if(!owner)throw Error('FORBIDDEN');}},
 '../../../../lib/support-session':{supportSession:async()=>support},'../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},'../../../../lib/company-server':{companyContext:async()=>({manager})},'../../../../lib/suite/modules-server':{suiteModulesEnabled:()=>true,suiteModuleAccess:async(actor,feature,org)=>{calls.push(['access',{actor,feature,org}]);return true;}}
});
const body={action:'product',request_id:'00000000-0000-4000-8000-000000000099'};const req=(f=input(body),origin='https://qa.test')=>new Request('https://qa.test/api/suite/modules',{method:'POST',headers:{Origin:origin},body:f});
assert.equal((await POST(req())).status,303);assert.equal(calls[0][1].p_actor,user.id);
owner=false;assert.equal((await POST(req())).status,403);owner=true;support=true;assert.equal((await POST(req())).status,403);support=false;assert.equal((await POST(req(input(body),'https://evil.test'))).status,403);
const seat=input({action:'seat',request_id:body.request_id,organization_id:body.request_id,addon_key:'suite_test',user_id:user.id,operation:'assign'});manager=false;assert.equal((await POST(req(seat))).status,403);manager=true;assert.equal((await POST(req(seat))).status,303);
assert.equal((await GET(new Request('https://qa.test/api/suite/modules?feature=opportunities&actor=forged'))).status,200);assert.equal(calls.at(-1)[1].actor,user.id);
user=null;assert.equal((await GET(new Request('https://qa.test/api/suite/modules?feature=opportunities'))).status,401);
});
