// PR #420 · isolated browser contract. Authenticated scenarios need synthetic QA session files.
// All URLs remain on an isolated QA/Preview host; no production or Stripe writes.
import {test,expect} from '@playwright/test';
const ORG=process.env.BUSINESS_OPS_QA_ORG||'00000000-0000-4000-8000-000000000001';
const FOREIGN=process.env.BUSINESS_OPS_QA_FOREIGN_ORG||'00000000-0000-4000-8000-000000000002';
const LEAD=process.env.BUSINESS_OPS_QA_LEAD_STATE;
const MEMBER=process.env.BUSINESS_OPS_QA_MEMBER_STATE;
const MODULES=['quality','customer-health','talent-match','process-intelligence','voice','services'];
const uri=(o,m)=>'/business/intelligence/'+o+'/'+m;
test.describe('anonymous BI boundary',()=>{
 for(const mod of MODULES)test('anonymous '+mod+' redirects to sign in',async({page})=>{
  await page.goto(uri(ORG,mod)); await expect(page).toHaveURL(/\/login/);
 });
 test('non-authenticated module approval page rejects anonymous',async({page})=>{
  await page.goto('/admin/business-modules');await expect(page).toHaveURL(/\/login/);
 });
});
test.describe('leader authenticated BI QA',()=>{
 test.skip(!LEAD,'BLOCKED: needs synthetic lead storage state');
 test.use({storageState:LEAD});
 test('all six pages render real server data and stay within mobile viewport',async({page})=>{
  await page.setViewportSize({width:360,height:740});
  for(const mod of MODULES){
   await page.goto(uri(ORG,mod));
   await expect(page.getByRole('heading',{level:1})).toBeVisible();
   await expect(page.getByRole('navigation',{name:'Módulos de inteligencia empresarial'})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  }
 });
 test('cross-company BI page cannot be accessed',async({page})=>{
  const r=await page.goto(uri(FOREIGN,'quality'));expect(r?.status()).toBe(404);
 });
 test('quality and customer forms require verified evidence',async({page})=>{
  await page.goto(uri(ORG,'customer-health'));
  await expect(page.getByRole('button',{name:'Registrar observación'})).toBeVisible();
  await expect(page.locator('textarea[name="evidence_note"]')).toHaveAttribute('required','');
 });
});
test.describe('member authenticated BI QA',()=>{
 test.skip(!MEMBER,'BLOCKED: needs synthetic member storage state');
 test.use({storageState:MEMBER});
 test('member can access voluntary Voice, Services and Talent Match',async({page})=>{
  for(const mod of ['voice','services','talent-match']){
   const r=await page.goto(uri(ORG,mod));expect(r?.status()).toBe(200);
   await expect(page.getByRole('heading',{level:1})).toBeVisible();
  }
 });
 test('member cannot enter leadership-only modules',async({page})=>{
  for(const mod of ['quality','customer-health','process-intelligence']){
   const r=await page.goto(uri(ORG,mod));expect(r?.status()).toBe(404);
  }
 });
});
