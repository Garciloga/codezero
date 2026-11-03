import {test,expect} from '@playwright/test';
const requireQA=(key)=>{const v=process.env[key];if(!v)throw Error('BLOCKED: missing Stripe TEST E2E setup '+key);return v;};
const org=requireQA('TALENT_EMPLOYER_E2E_ORG_ID');
const requestId=requireQA('TALENT_EMPLOYER_E2E_ACCEPTED_BILLING_REQUEST_ID');
const owner=JSON.parse(requireQA('TALENT_EMPLOYER_E2E_OWNER_STATE'));
const employer=JSON.parse(requireQA('TALENT_EMPLOYER_E2E_COMPANY_STATE'));
if(requireQA('TALENT_EMPLOYER_E2E_STRIPE_QA')!=='1')
 throw Error('BLOCKED: real test-mode Stripe Tax E2E is mandatory');
test('QA Stripe Tax invoice: owner drafts, finalizes and company sees only sandbox invoice',async({browser,baseURL})=>{
 const staff=await browser.newContext({baseURL,storageState:owner});
 const company=await browser.newContext({baseURL,storageState:employer});
 try{
  const admin=await staff.newPage(),buyer=await company.newPage();
  await admin.goto('/admin/crm/talent');
  const caseCard=admin.getByText(requestId,{exact:true}).locator('xpath=ancestor::article');
  await expect(caseCard.getByText('Facturación de prueba · Stripe Tax')).toBeVisible();
  const form=caseCard.locator('form[action="/api/admin/crm/talent/billing"]');
  await form.locator('input[name="billingEmail"]').fill(requireQA('TALENT_EMPLOYER_E2E_BILLING_EMAIL'));
  await form.locator('input[name="billingLine1"]').fill(requireQA('TALENT_EMPLOYER_E2E_BILLING_LINE1'));
  await form.locator('input[name="billingCity"]').fill(requireQA('TALENT_EMPLOYER_E2E_BILLING_CITY'));
  await form.locator('input[name="billingState"]').fill(requireQA('TALENT_EMPLOYER_E2E_BILLING_STATE'));
  await form.locator('input[name="billingPostalCode"]').fill(requireQA('TALENT_EMPLOYER_E2E_BILLING_POSTAL'));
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
