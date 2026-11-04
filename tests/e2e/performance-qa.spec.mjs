import {test,expect,devices} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {performanceQaOrigin,syntheticQaEmail,qaUuid,qaOnlyDisposable} from '../../lib/perf/qa-browser-guards.mjs';
const env=process.env;
const required=k=>{const v=env[k];if(!v)throw Error('QA_E2E_CONFIGURATION_MISSING: '+k);return v};
const origin=performanceQaOrigin(required('GARCILOGA_PERF_QA_URL'));
qaOnlyDisposable(required('GARCILOGA_PERF_QA_DISPOSABLE'));
const org=qaUuid(required('GARCILOGA_PERF_QA_ORG'));
const foreignOrg=qaUuid(required('GARCILOGA_PERF_QA_FOREIGN_ORG'));
const employeeId=qaUuid(required('GARCILOGA_PERF_QA_EMPLOYEE_ID'));
const employeeName=required('GARCILOGA_PERF_QA_EMPLOYEE_NAME');
const orgName=required('GARCILOGA_PERF_QA_ORG_NAME');
const bypass=required('GARCILOGA_PERF_QA_BYPASS');
if(org===foreignOrg||employeeName.length<3||employeeName.length>120||!/(?:QA|E2E|TEST)/i.test(employeeName)||
 !/(?:QA|E2E|TEST)/i.test(orgName)||orgName.length>120)throw Error('QA_E2E_UNSAFE_FIXTURE');
const roles=['OWNER','ADMIN','MANAGER','EMPLOYEE','PEER_A','PEER_B','OUTSIDER'];
const identities=Object.fromEntries(roles.map(role=>[role.toLowerCase(),{
 email:syntheticQaEmail(required('GARCILOGA_PERF_QA_'+role+'_EMAIL')),
 password:required('GARCILOGA_PERF_QA_'+role+'_PASSWORD')
}]));
test.describe.configure({mode:'serial'});
async function openAs(browser,role,mobile=false,scheme='light'){
 const {defaultBrowserType,...preset}=devices[mobile?'Pixel 7':'Desktop Chrome'];
 const context=await browser.newContext({...preset,baseURL:origin,colorScheme:scheme,locale:'es-MX',
  viewport:mobile?{width:390,height:844}:{width:1365,height:900}});
 // Apply bypass exclusively to the protected QA host. NEVER forward the secret to Supabase.
 await context.route(origin+'/**',route=>route.continue({headers:{
  ...route.request().headers(),'x-vercel-protection-bypass':bypass}}));
 const page=await context.newPage();
 const res=await page.goto('/login',{waitUntil:'domcontentloaded'});
 expect(res?.status()).toBe(200);
 await page.locator('input[name="email"]').fill(identities[role].email);
 await page.locator('input[name="password"]').fill(identities[role].password);
 const login=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');
 await page.locator('form button[type="submit"]').click();
 expect((await login).status(),'real Supabase QA login: '+role).toBe(200);
 return {page,context};
}
async function startReview(page,subject,kind,cycleId,ownerName){
 await page.goto('/desempeno?empresa='+encodeURIComponent(org)+'&ciclo='+encodeURIComponent(cycleId));
 const target=page.getByRole('listitem').filter({hasText:ownerName});
 await target.getByRole('button',{name:'Iniciar evaluación'}).first().click();
 await expect(page).toHaveURL(/\/desempeno\/evaluacion\/[0-9a-f-]{36}/);
 return page.url().split('/').at(-1);
}
async function submitScores(page,value){
 const fieldsets=page.locator('fieldset');
 const n=await fieldsets.count();expect(n,'real position competency rubric').toBeGreaterThan(0);
 for(let i=0;i<n;i++)await fieldsets.nth(i).locator('label').nth(value-1).click();
 await page.getByRole('button',{name:'Enviar evaluación'}).click();
 await expect(page).toHaveURL(/\/desempeno(?:\?|$)/);
}
test('real QA: admin cycle, employee + manager + two peers, privacy, skills gap and career OKR',async({browser},info)=>{
 test.skip(info.project.name!=='desktop','Full write journey runs once, not twice on mobile');
 const opened=[];let owner=null,cycleId=null,managerReview=null,cycleName=null;
 try{
  owner=await openAs(browser,'owner');opened.push(owner.context);
  await test.step('owner opens real QA evaluation cycle',async()=>{
   const page=owner.page;
   await page.goto('/desempeno?empresa='+encodeURIComponent(org));
   await expect(page.getByRole('heading',{name:'Evaluación de desempeño'})).toBeVisible();
   // Only an explicit disposable QA organization is eligible for writes.
   await expect(page.getByRole('option',{name:orgName})).toHaveCount(1);
   cycleName='E2E QA Desempeño '+randomUUID().slice(0,8);
   const today=new Date().toISOString().slice(0,10),later=new Date(Date.now()+30*864e5).toISOString().slice(0,10);
   await page.getByLabel('Nombre del período').fill(cycleName);
   await page.getByLabel('Inicio',{exact:true}).fill(today);
   await page.getByLabel('Fin',{exact:true}).fill(later);
   await page.getByRole('button',{name:'Abrir período'}).click();
   await expect(page).toHaveURL(/ciclo=[0-9a-f-]{36}/);
   cycleId=new URL(page.url()).searchParams.get('ciclo');qaUuid(cycleId);
  });
  const admin=await openAs(browser,'admin');opened.push(admin.context);
  await test.step('independent admin sees cycle, without becoming the reviewer',async()=>{
   await admin.page.goto('/desempeno?empresa='+org+'&ciclo='+cycleId);
   await expect(admin.page.locator('body')).toContainText(cycleName);
  });
  const employee=await openAs(browser,'employee');opened.push(employee.context);
  await test.step('employee submits their own competency review',async()=>{
   await employee.page.goto('/desempeno?empresa='+org+'&ciclo='+cycleId);
   await employee.page.getByRole('button',{name:'Iniciar evaluación'}).first().click();
   await expect(employee.page).toHaveURL(/\/desempeno\/evaluacion\/[0-9a-f-]{36}/);
   await submitScores(employee.page,4);
   await expect(employee.page.locator('body')).toContainText('Mi autoevaluación');
  });
  const manager=await openAs(browser,'manager');opened.push(manager.context);
  await test.step('direct team leader submits human review',async()=>{
   managerReview=await startReview(manager.page,employeeId,'manager',cycleId,employeeName);
   await submitScores(manager.page,3);
  });
  for(const [role,score] of [['peer_a',4],['peer_b',2]]){
   const actor=await openAs(browser,role);opened.push(actor.context);
   await test.step('consented same-team peer sends their own review ('+role+')',async()=>{
    await startReview(actor.page,employeeId,'peer',cycleId,employeeName);
    await submitScores(actor.page,score);
   });
  }
  const outsider=await openAs(browser,'outsider');opened.push(outsider.context);
  await test.step('other tenant cannot open manager review or see target cycle',async()=>{
   const r=await outsider.page.goto('/desempeno/evaluacion/'+managerReview);
   expect(r?.status()).toBe(404);
   await outsider.page.goto('/desempeno?empresa='+org+'&ciclo='+cycleId);
   await expect(outsider.page.locator('body')).not.toContainText(cycleName);
  });
  await test.step('employee sees anonymous aggregate of two peers and no identities',async()=>{
   const r=await employee.page.goto('/desempeno/brechas/'+cycleId+'/'+employeeId);
   expect(r?.status()).toBe(200);
   await expect(employee.page.getByRole('heading',{name:'Skills Gap Analysis'})).toBeVisible();
   await expect(employee.page.locator('body')).toContainText('3.0 (2)');
   await expect(employee.page.locator('body')).not.toContainText(identities.peer_a.email);
   await expect(employee.page.locator('body')).not.toContainText(identities.peer_b.email);
  });
  await test.step('employee activates persisted career plan with measurable key result',async()=>{
   await employee.page.goto('/desempeno/planes/'+employeeId+'/nuevo?empresa='+org+'&ciclo='+cycleId);
   const objective='E2E QA objetivo '+randomUUID().slice(0,8);
   await employee.page.locator('#objective').fill(objective);
   await employee.page.locator('input[aria-label="Descripción"]').first().fill('Mejorar seguimiento de casos con evidencia');
   await employee.page.getByRole('button',{name:'Activar plan'}).click();
   await expect(employee.page).toHaveURL(new RegExp('/desempeno/planes/'+employeeId+'(?:\\?|$)'));
   await expect(employee.page.locator('body')).toContainText(objective);
  });
 } finally {
  // Finish the QA cycle, retaining only explicitly disposable QA evidence.
  if(owner&&cycleId)try{
   await owner.page.goto('/desempeno?empresa='+org+'&ciclo='+cycleId);
   owner.page.once('dialog',d=>d.accept());
   await owner.page.getByRole('button',{name:'Cerrar período'}).click({timeout:7000});
  }catch{}
  await Promise.all(opened.map(c=>c.close().catch(()=>{})));
 }
});
test('real QA mobile: role-specific screens in light/dark without clipped content',async({browser},info)=>{
 test.skip(info.project.name!=='android','Mobile-only no-write journey');
 for(const scheme of ['light','dark']){
  const actor=await openAs(browser,'employee',true,scheme);
  try{
   for(const path of ['/desempeno?empresa='+org,'/desempeno/planes/'+employeeId]){
    const errors=[];actor.page.on('pageerror',e=>errors.push(e.message));
    const r=await actor.page.goto(path);
    expect(r?.status()).toBe(200);
    const geom=await actor.page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
    expect(geom.scroll-geom.client,'horizontal overflow: '+path+' '+scheme).toBeLessThanOrEqual(1);
    expect(errors,'JS errors: '+path+' '+scheme).toEqual([]);
    actor.page.removeAllListeners('pageerror');
   }
  }finally{await actor.context.close()}
 }
});