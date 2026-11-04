// Garciloga Business Operations · E2E. Los flujos autenticados requieren un entorno QA con
// dos organizaciones sintéticas y sesiones guardadas; sin ellas se marcan como omitidos (BLOCKED).
import {test,expect} from '@playwright/test';
const ORG=process.env.BUSINESS_OPS_QA_ORG||'00000000-0000-4000-8000-000000000001';
const FOREIGN=process.env.BUSINESS_OPS_QA_FOREIGN_ORG||'00000000-0000-4000-8000-000000000002';
const LEAD=process.env.BUSINESS_OPS_QA_LEAD_STATE,MEMBER=process.env.BUSINESS_OPS_QA_MEMBER_STATE;
const MODULES=['','/handoff','/processes','/knowledge','/onboarding','/coverage','/pulse'];

test.describe('límites anónimos',()=>{
 for(const m of MODULES)test(`sin sesión ${m||'/'} redirige a login`,async({page})=>{
  await page.goto(`/business/operations/${ORG}${m}`);await expect(page).toHaveURL(/\/login/);
 });
 test('APIs sin sesión no revelan datos',async({request})=>{
  for(const p of ['reports?module=handoff','knowledge?q=x','files?path=x'])expect((await request.get(`/api/business/operations/${ORG}/${p}`,{maxRedirects:0})).status()).toBe(404);
  expect((await request.post(`/api/business/operations/${ORG}/files`,{multipart:{target:'comment'}})).status()).toBe(403);
 });
});

test.describe('líder autenticado (QA)',()=>{
 test.skip(!LEAD,'BLOCKED: falta BUSINESS_OPS_QA_LEAD_STATE');
 test.use({storageState:LEAD});
 test('navegación local y vistas sin desbordamiento horizontal',async({page})=>{
  for(const m of MODULES){
   await page.goto(`/business/operations/${ORG}${m}`);
   await expect(page.getByRole('navigation',{name:/Business Operations/})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  }
 });
 test('handoff: crear expediente y agregar checklist',async({page})=>{
  await page.goto(`/business/operations/${ORG}/handoff`);
  const title='QA handoff '+Date.now();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Responsable entrante').selectOption({index:1});
  await page.getByRole('button',{name:/Crear/}).click();
  await expect(page.getByRole('heading',{name:title})).toBeVisible();
  await page.locator('#k-checklist').locator('..').getByLabel('Elemento').fill('Accesos CRM');
  await page.locator('#k-checklist').locator('..').getByRole('button',{name:'Agregar'}).click();
  await expect(page.getByText('Accesos CRM')).toBeVisible();
 });
 test('reporte CSV descargable',async({request})=>{
  const r=await request.get(`/api/business/operations/${ORG}/reports?module=operations`);
  expect(r.status()).toBe(200);expect(r.headers()['content-type']).toContain('text/csv');expect(r.headers()['cache-control']).toContain('no-store');
 });
 test('aislamiento: organización ajena responde 404',async({page,request})=>{
  const res=await page.goto(`/business/operations/${FOREIGN}/handoff`);expect(res.status()).toBe(404);
  expect((await request.get(`/api/business/operations/${FOREIGN}/reports?module=handoff`)).status()).toBe(404);
 });
});

test.describe('colaborador autenticado (QA)',()=>{
 test.skip(!MEMBER,'BLOCKED: falta BUSINESS_OPS_QA_MEMBER_STATE');
 test.use({storageState:MEMBER});
 test('Team Pulse y reportes restringidos',async({page,request})=>{
  await page.goto(`/business/operations/${ORG}/pulse`);await expect(page.getByText(/No tienes permiso/)).toBeVisible();
  expect((await request.get(`/api/business/operations/${ORG}/reports?module=handoff`)).status()).toBe(404);
 });
});
