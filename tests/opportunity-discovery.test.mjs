import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {discoveryQuery,canonicalVacancyUrl,normalizeDiscovery}=loadTs('lib/opportunity-discovery.ts');
const url='https://himalayas.app/companies/example/jobs/customer-success';
const job={title:'Customer Success',companyName:'Example',guid:url,locationRestrictions:['Mexico'],pubDate:1700000000,expiryDate:2000000000,minSalary:30000,maxSalary:40000,currency:'USD',salaryPeriod:'annual',excerpt:'<p>Build customer relationships</p>'};
test('validates bounded search inputs and never accepts arbitrary URLs',()=>{
 assert.deepEqual(discoveryQuery({query:'  Customer Success  '}),{query:'Customer Success',country:'MX',page:1});
 for(const bad of [null,[],{query:'x'},{query:'valid',country:'localhost'},{query:'valid',page:0},{query:'valid',page:1.5},{query:'valid',page:21}])assert.throws(()=>discoveryQuery(bad));
});
test('canonical URLs retain provider attribution and reject unsafe origins',()=>{
 assert.equal(canonicalVacancyUrl(url+'/?utm_source=test#x'),url);
 for(const bad of ['http://himalayas.app/companies/x/jobs/y','https://himalayas.app.evil.test/companies/x/jobs/y','https://user@himalayas.app/companies/x/jobs/y','https://127.0.0.1/companies/x/jobs/y','javascript:alert(1)','https://himalayas.app:8443/companies/x/jobs/y'])assert.equal(canonicalVacancyUrl(bad),null);
});
test('provider normalization strips HTML, preserves currency and period, deduplicates and excludes expired jobs',()=>{
 const result=normalizeDiscovery({jobs:[job,job,{...job,guid:url+'-expired',expiryDate:1},{...job,guid:'https://evil.test/attack',applicationLink:'javascript:alert(1)'}],totalCount:4,updatedAt:1700000000},1800000000000);
 assert.equal(result.jobs.length,1);assert.equal(result.jobs[0].note,'Build customer relationships');
 assert.equal(result.jobs[0].salary,'USD 30,000 – 40,000 / año');assert.equal(result.jobs[0].source,'Himalayas');assert.equal(result.jobs[0].publishedOn,'2023-11-14');
 assert.throws(()=>normalizeDiscovery({jobs:'invalid'}));
});
test('no salary or publication date is invented when the source omits it',()=>{
 const result=normalizeDiscovery({jobs:[{...job,minSalary:null,maxSalary:null,pubDate:undefined}]},1800000000000);
 assert.equal(result.jobs[0].salary,undefined);assert.equal(result.jobs[0].publishedOn,undefined);
});
function route({session={user:{id:'verified-user'},profile:{status:'active'}},allowed=true,trusted=true,enabled=true,providerError=false}={}){
 const calls=[];const module=loadTs('app/api/opportunities/discover/route.ts',{
  '../../../../lib/admin':{createAdminSupabase:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:{records:[],skipped:1},error:null};}})},
  '../../../../lib/workspace-server':{workspaceUser:async()=>session},
  '../../../../lib/workspace-sandbox':{workspaceEnabled:()=>enabled,trustedWorkspaceMutation:()=>trusted},
  '../../../../lib/opportunities-server':{opportunitiesEnabled:()=>true,hasOpportunitiesAccess:async()=>allowed},
  '../../../../lib/opportunity-discovery-server':{discoverVacancies:async q=>{if(providerError)throw Error('PROVIDER_BUSY');return {...normalizeDiscovery({jobs:[job]},1800000000000),query:q};}},
 });
 return {POST:module.POST,calls};
}
const request=body=>new Request('https://garciloga.test/api/opportunities/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('gates disabled, foreign-origin, anonymous and non-premium requests before import',async()=>{
 for(const [options,status] of [[{enabled:false},404],[{trusted:false},403],[{session:null},401],[{allowed:false},402]]){
  const r=route(options);assert.equal((await r.POST(request({action:'search',query:'success'}))).status,status);assert.equal(r.calls.length,0);
 }
});
test('imports server verified jobs for the authenticated user and ignores forged client fields',async()=>{
 const r=route();const res=await r.POST(request({action:'import',query:'success',ids:[url],userId:'attacker',data:{title:'forged'}}));
 assert.equal(res.status,200);assert.equal(r.calls[0].args.p_user_id,'verified-user');assert.equal(r.calls[0].args.p_items[0].data.title,'Customer Success');
 assert.equal(r.calls[0].args.p_items[0].data.status,'pending');
 assert.equal(r.calls[0].args.p_items[0].key,url);
});
test('rejects unknown selections, oversized batches and provider failures without writing',async()=>{
 const r=route();assert.equal((await r.POST(request({action:'import',query:'success',ids:[url+'-missing']}))).status,409);
 assert.equal((await r.POST(request({action:'import',query:'success',ids:Array(21).fill(url)}))).status,400);assert.equal(r.calls.length,0);
 const busy=route({providerError:true});assert.equal((await busy.POST(request({action:'search',query:'success'}))).status,503);assert.equal(busy.calls.length,0);
});
