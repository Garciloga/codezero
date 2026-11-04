import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const fixtures=process.env.TALENT_EMPLOYER_E2E_FIXTURES_FILE?
 JSON.parse(readFileSync(process.env.TALENT_EMPLOYER_E2E_FIXTURES_FILE,'utf8')):null;
const env=(name)=>{const value=process.env[name];if(!value)throw Error('BLOCKED: missing '+name);return value;};
const state=(role,name)=>fixtures?JSON.parse(readFileSync(fixtures.states[role],'utf8')):JSON.parse(env(name));
const ownerState=state('owner','TALENT_EMPLOYER_E2E_OWNER_STATE');
const companyState=state('company','TALENT_EMPLOYER_E2E_COMPANY_STATE');
const outsiderState=state('outsider','TALENT_EMPLOYER_E2E_OUTSIDER_STATE');
const unavailableCase='00000000-0000-4000-8000-000000000000';

test('The 15-component Harkat workspace, agenda and demand radar remain owner-only',async({browser,baseURL})=>{
 const owner=await browser.newContext({baseURL,storageState:ownerState});
 const buyer=await browser.newContext({baseURL,storageState:companyState});
 const outsider=await browser.newContext({baseURL,storageState:outsiderState});
 try{
  const own=await owner.newPage();
  await own.goto('/admin/crm/headhunting');
  await expect(own.getByRole('link',{name:/Agenda y SLA/})).toBeVisible();
  await expect(own.getByRole('link',{name:/Radar de demanda/})).toBeVisible();
  await own.goto('/admin/crm/headhunting/agenda');
  await expect(own.getByRole('heading',{name:'Agenda y alertas de búsqueda'})).toBeVisible();
  await own.goto('/admin/crm/headhunting/radar');
  await expect(own.getByRole('heading',{name:'Radar de posiciones y oportunidades'})).toBeVisible();
  for(const context of [buyer,outsider]){
   for(const route of [
    '/admin/crm/headhunting/agenda',
    '/admin/crm/headhunting/radar',
    '/admin/crm/headhunting/operador?case='+unavailableCase
   ]){
    const response=await context.request.get(route);
    expect(response.status()).toBe(404);
   }
   const denied=await context.request.post('/api/admin/crm/headhunting/operador',{
    form:{action:'brief',requestId:unavailableCase,currency:'MXN',questionsAndNotes:'No debe aceptar esta escritura no autorizada'}
   });
   expect(denied.status()).toBe(403);
  }
 }finally{await Promise.all([owner.close(),buyer.close(),outsider.close()]);}
});
test('Owner can open a real private case operator without exposing it to customers',async({browser,baseURL})=>{
 const requestId=fixtures?.requestId??process.env.TALENT_EMPLOYER_E2E_REQUEST_ID;
 test.skip(!requestId,'Requires a QA case ID from an approved synthetic fixture');
 const owner=await browser.newContext({baseURL,storageState:ownerState});
 const buyer=await browser.newContext({baseURL,storageState:companyState});
 try{
  const page=await owner.newPage();
  await page.goto('/admin/crm/headhunting/operador?case='+encodeURIComponent(requestId));
  await expect(page.getByRole('heading',{name:'Operador de selección y contratación'})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Briefing empresarial inteligente/})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Entrevistas, scorecards y simulaciones/})).toBeVisible();
  const unauthorized=await buyer.request.get('/admin/crm/headhunting/operador?case='+encodeURIComponent(requestId));
  expect(unauthorized.status()).toBe(404);
 }finally{await Promise.all([owner.close(),buyer.close()]);}
});
