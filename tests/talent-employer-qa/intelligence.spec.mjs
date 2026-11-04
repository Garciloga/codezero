import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const fixtures=process.env.TALENT_EMPLOYER_E2E_FIXTURES_FILE?
 JSON.parse(readFileSync(process.env.TALENT_EMPLOYER_E2E_FIXTURES_FILE,'utf8')):null;
const env=(key)=>{const v=process.env[key];if(!v)throw Error('BLOCKED: missing '+key);return v;};
const state=(role,key)=>fixtures?JSON.parse(readFileSync(fixtures.states[role],'utf8')):JSON.parse(env(key));
const ownerState=state('owner','TALENT_EMPLOYER_E2E_OWNER_STATE');
const companyState=state('company','TALENT_EMPLOYER_E2E_COMPANY_STATE');
const outsiderState=state('outsider','TALENT_EMPLOYER_E2E_OUTSIDER_STATE');
test('Harkat and assessment private center enforce owner-only access',async({browser,baseURL})=>{
 const owner=await browser.newContext({baseURL,storageState:ownerState});
 const company=await browser.newContext({baseURL,storageState:companyState});
 const outsider=await browser.newContext({baseURL,storageState:outsiderState});
 try{
  const own=await owner.newPage(),other=await outsider.newPage(),client=await company.newPage();
  await own.goto('/admin/crm/headhunting');
  await expect(own.getByRole('heading',{name:'Centro de negocios de Headhunting'})).toBeVisible();
  await expect(own.getByRole('link',{name:'Evaluaciones'}).first()).toBeVisible();
  await own.goto('/admin/crm/evaluaciones');
  await expect(own.getByRole('heading',{name:'Evaluaciones · Inteligencia de selección'})).toBeVisible();
  // Missing recommendation schema must not leak data or fake successful counts.
  await expect(own.getByText('El repositorio de recomendaciones aún no está disponible en este entorno.')).toHaveCount(0);
  const blocked=await Promise.all([other.goto('/admin/crm/headhunting'),other.goto('/admin/crm/evaluaciones')].map(async p=>p));
  // Separate client context avoids cross-company reuse of owner cookies.
  const clientResult=await client.goto('/admin/crm/headhunting');
  expect(clientResult?.status()).toBe(404);
  expect(blocked[1]?.status()).toBe(404);
  const denied=await company.request.post('/api/admin/crm/evaluaciones',{form:{requestId:'invalid',linkId:'invalid',outcome:'pending',rationale:'A'.repeat(30),evidenceSummary:'Evaluación QA no persistida'}});
  expect(denied.status()).toBe(403);
 }finally{await Promise.all([owner.close(),company.close(),outsider.close()]);}
});
