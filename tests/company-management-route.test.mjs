import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {validCompanyManagementActionForm,unambiguousCompanyManagementForm,mexicoCityContractExpiry} from '../lib/company-manage-input.ts';
let privilegedCalls=0;
globalThis.__companyRouteQA={
 companyContext:async()=>({}),deliverCompanyInvitation:async()=>{throw Error('unexpected delivery');},
 NextResponse:{redirect:()=>new Response(null,{status:303})},
 workspaceUser:async()=>({user:{id:'qa-actor'},profile:{role:'admin'}}),
 createAdminSupabase:()=>{privilegedCalls++;throw Error('privileged client must not be created');},
 boundedForm:async req=>req.formData(),unambiguousCompanyManagementForm,validCompanyManagementActionForm,mexicoCityContractExpiry,
 isUuid:()=>true,trustedWorkspaceMutation:()=>true,consumeRateLimit:async()=>({allowed:true}),
};
const source=readFileSync(new URL('../app/api/company/manage/route.ts',import.meta.url),'utf8');
const imports=Object.keys(globalThis.__companyRouteQA).join(',');
const body=source.replace(/^import .*;\r?\n/gm,'');
const route=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(`const {${imports}}=globalThis.__companyRouteQA;\n`+body)).toString('base64'));
for(const kind of ['unknown-field','foreign-field','invalid-checkbox','duplicate-action'])test(`actual company POST: ${kind} returns 400 before privileged access`,async()=>{
 const form=new FormData();form.set('action','invite');form.set('organization_id','00000000-0000-4000-8000-000000000001');
 if(kind==='unknown-field')form.set('is_platform_owner','1');
 if(kind==='foreign-field')form.set('seats','999');
 if(kind==='invalid-checkbox'){form.set('action','brand_permission');form.set('enabled','true');}
 if(kind==='duplicate-action')form.append('action','contract_create');
 const response=await route.POST(new Request('https://qa.example.test/api/company/manage',{method:'POST',body:form}));
 assert.equal(response.status,400);assert.equal(privilegedCalls,0);
});
