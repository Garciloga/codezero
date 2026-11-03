import {test,expect} from '@playwright/test';
import published from '../../lib/position-curricula/published.json' with {type:'json'};
const env=(key)=>{const value=process.env[key];if(!value)throw Error('BLOCKED: missing E2E QA configuration '+key);return value;};
const org=env('TALENT_EMPLOYER_E2E_ORG_ID');
const employerState=JSON.parse(env('TALENT_EMPLOYER_E2E_COMPANY_STATE'));
const ownerState=JSON.parse(env('TALENT_EMPLOYER_E2E_OWNER_STATE'));
const outsiderState=JSON.parse(env('TALENT_EMPLOYER_E2E_OUTSIDER_STATE'));
const role=published[0];
test('empresa normal solicita, dueño cotiza, outsider no accede',async({browser,baseURL})=>{
 const company=await browser.newContext({baseURL,storageState:employerState});
 const owner=await browser.newContext({baseURL,storageState:ownerState});
 const outsider=await browser.newContext({baseURL,storageState:outsiderState});
 try{
  const client=await company.newPage(),admin=await owner.newPage(),other=await outsider.newPage();
  await client.goto('/talent/empresa/'+org);
  await expect(client.getByRole('heading',{name:'Solicita talento especializado.'})).toBeVisible();
  await client.getByRole('button',{name:role.title,exact:true}).click();
  await client.getByLabel('Número de contrataciones').fill('1');
  await client.getByLabel('Requisitos del puesto (uno por línea)').fill('Experiencia demostrable en funciones del puesto');
  await client.getByLabel('Competencias esperadas (una por línea)').fill('Resolución de problemas');
  await client.getByLabel('Responsabilidades principales (una por línea)').fill('Entregar resultados verificables');
  await client.getByLabel('Criterios de evaluación (uno por línea)').fill('Entrevista estructurada y caso práctico');
  await client.getByRole('button',{name:'Solicitar cotización',exact:true}).click();
  await expect(client.getByRole('heading',{name:'Solicitud registrada'})).toBeVisible();
  const requestId=(await client.getByRole('status').locator('code').innerText()).trim();
  expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
  await admin.goto('/admin/crm/talent');
  const caseCard=admin.getByText(requestId,{exact:true}).locator('xpath=ancestor::article');
  await expect(caseCard).toBeVisible();
  await caseCard.getByLabel('Próxima etapa').selectOption('quoted');
  await caseCard.getByLabel('Propuesta comercial (necesaria para cotizar)').fill('Cotización QA E2E. Sujeta a acuerdo, sin cargos automáticos.');
  await caseCard.getByRole('button',{name:'Actualizar solicitud'}).click();
  await expect(admin.getByText('Solicitud actualizada.')).toBeVisible();
  await client.reload();
  await expect(client.getByText('Cotización emitida')).toBeVisible();
  await expect(client.getByText(/Cotización QA E2E/)).toBeVisible();
  const outsiderResponse=await other.goto('/talent/empresa/'+org);
  expect(outsiderResponse?.status()).toBe(404);
  const api=await outsider.request.get('/api/talent/empresa/'+org+'/requests');
  expect(api.status()).toBe(403);
  await expect(client.getByRole('button',{name:'Postularme'})).toHaveCount(0);
 }finally{
  await Promise.all([company.close(),owner.close(),outsider.close()]);
 }
});
