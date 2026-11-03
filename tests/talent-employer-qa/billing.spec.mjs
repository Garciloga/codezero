import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const requireQA=(key)=>{const v=process.env[key];if(!v)throw Error('BLOCKED: missing Stripe TEST E2E setup '+key);return v;};
const fixtures=process.env.TALENT_EMPLOYER_E2E_FIXTURES_FILE?
 JSON.parse(readFileSync(process.env.TALENT_EMPLOYER_E2E_FIXTURES_FILE,'utf8')):null;
const org=fixtures?.org??requireQA('TALENT_EMPLOYER_E2E_ORG_ID');
const requestId=fixtures?.billingRequestId??requireQA('TALENT_EMPLOYER_E2E_ACCEPTED_BILLING_REQUEST_ID');
const state=(role,key)=>fixtures?JSON.parse(readFileSync(fixtures.states[role],'utf8')):JSON.parse(requireQA(key));
const owner=state('owner','TALENT_EMPLOYER_E2E_OWNER_STATE');
const employer=state('company','TALENT_EMPLOYER_E2E_COMPANY_STATE');
const billingValue=(key,field)=>fixtures?String(fixtures.billing[field]):requireQA(key);
if(requireQA('TALENT_EMPLOYER_E2E_STRIPE_QA')!=='1')
 throw Error('BLOCKED: real test-mode Stripe Tax E2E is mandatory');
test('QA Stripe Tax invoice: owner drafts, finalizes and company sees only sandbox invoice',async({browser,baseURL})=>{
 const staff=await browser.newContext({baseURL,storageState:owner});
 const company=await browser.newContext({baseURL,storageState:employer});
 try{
  const admin=await staff.newPage(),buyer=await company.newPage();
  const expectedSha=process.env.TALENT_EMPLOYER_EXPECTED_SHA;
  if(!expectedSha||!/^[0-9a-f]{40}$/.test(expectedSha))throw Error('BLOCKED: exact QA PR commit required');
  const revision=await company.request.get('/api/talent/empresa/'+org+'/requests');
  expect(revision.ok()).toBe(true);
  expect(revision.headers()['x-garciloga-commit']).toBe(expectedSha);
  await admin.goto('/admin/crm/talent');
  const caseCard=admin.getByText(requestId,{exact:true}).locator('xpath=ancestor::article');
  await expect(caseCard.getByText('Facturación de prueba · Stripe Tax')).toBeVisible();
  const form=caseCard.locator('form[action="/api/admin/crm/talent/billing"]');
  await form.locator('input[name="billingEmail"]').fill(billingValue('TALENT_EMPLOYER_E2E_BILLING_EMAIL','email'));
  await form.locator('input[name="billingLine1"]').fill(billingValue('TALENT_EMPLOYER_E2E_BILLING_LINE1','line1'));
  await form.locator('input[name="billingCity"]').fill(billingValue('TALENT_EMPLOYER_E2E_BILLING_CITY','city'));
  await form.locator('input[name="billingState"]').fill(billingValue('TALENT_EMPLOYER_E2E_BILLING_STATE','state'));
  await form.locator('input[name="billingPostalCode"]').fill(billingValue('TALENT_EMPLOYER_E2E_BILLING_POSTAL','postal'));
  await form.getByRole('button',{name:'Preparar borrador de factura en Stripe TEST'}).click();
  await expect(admin.getByText('Borrador Stripe de prueba preparado.')).toBeVisible();
  const draft=admin.getByText(requestId,{exact:true}).locator('xpath=ancestor::article');
  await draft.getByRole('button',{name:'Finalizar factura Stripe de prueba con impuestos calculados'}).click();
  await expect(admin.getByText('Factura de prueba finalizada.')).toBeVisible();
  await buyer.goto('/talent/empresa/'+org);
  await expect(buyer.getByText('Factura de prueba con Stripe Tax')).toBeVisible();
  await expect(buyer.getByText(/Impuestos calculados por Stripe/)).toBeVisible();
  const endpoint='/api/talent/empresa/'+org+'/test-payment?requestId='+requestId;
  const res=await company.request.get(endpoint,{maxRedirects:0});
  expect(res.status()).toBe(303);
  const destination=new URL(res.headers()['location']);
  expect(destination.protocol).toBe('https:');
  expect(destination.hostname).toBe('invoice.stripe.com');
 }finally{await Promise.all([staff.close(),company.close()]);}
});
