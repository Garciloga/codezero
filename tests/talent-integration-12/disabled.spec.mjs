import {test,expect} from '@playwright/test';
const org='00000000-0000-4000-8000-000000000001';
const client='00000000-0000-4000-8000-000000000101';
// Real Next routing and handlers, global OFF. No authenticated journey or Stripe operation.
const cases=[
 ['operations','GET',`/api/talent/operations/${org}`,null,404],
 ['candidate','GET',`/api/talent/candidate/${org}`,null,404],
 ['assessment','GET',`/api/talent/${org}/assessment`,null,404],
 ['simulations','POST','/api/talent/simulations',{organizationId:org,applicationId:client,action:'start'},404],
 ['intelligence','GET',`/api/talent/intelligence?organizationId=${org}&clientId=${client}`,null,404],
 ['development','GET',`/api/talent/development?organization_id=${org}`,null,404],
 ['finance','GET',`/api/talent/finance?organization=${org}`,null,403],
 ['network','POST','/api/admin/talent/sourcing',{},404],
 ['invitation','POST','/api/talent/invitation',{},404],
];
for(const [name,method,path,data,status] of cases)test('global OFF denies '+name,async({request,baseURL})=>{
 const response=await request.fetch(path,{method,...(data?{data}:{}),headers:{origin:baseURL},maxRedirects:0});
 expect(response.status()).toBe(status);
 expect(await response.text()).toContain('TALENT_DISABLED');
});
