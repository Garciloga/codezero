import {test,expect,devices} from '@playwright/test';
import {randomUUID} from 'node:crypto';

/** Real QA browser acceptance. No fixtures or mocked HTTP responses.
 * Run only against protected Preview with disposable QA accounts and a QA-only organization.
 * All test identities must already have active memberships: manager, admin, learner, outsider.
 */
const env=process.env;
const requireKey=(key)=>{
 const v=env[key];
 if(!v)throw Error('QA_E2E_CONFIGURATION_MISSING: '+key);
 return v;
};
const base=requireKey('GARCILOGA_COMPANY_COURSE_QA_URL');
const org=requireKey('GARCILOGA_COMPANY_COURSE_QA_ORG');
const learnerId=requireKey('GARCILOGA_COMPANY_COURSE_QA_LEARNER_ID');
const identities=Object.fromEntries(['MANAGER','ADMIN','LEARNER','OUTSIDER'].map(role=>[
 role.toLowerCase(),{
  email:requireKey('GARCILOGA_COMPANY_COURSE_QA_'+role+'_EMAIL'),
  password:requireKey('GARCILOGA_COMPANY_COURSE_QA_'+role+'_PASSWORD')
 }
]));
const parsed=new URL(base);
if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.vercel.app')||
 !/codezero/i.test(parsed.hostname)||
 !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(org)||
 !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(learnerId))throw Error('QA_E2E_UNSAFE_TARGET');
// Protect QA sessions; disable sensitive browser trace and HAR exports.
test.describe.configure({mode:'serial'});
const courseBase=()=>'\/teams\/'+org+'\/company-courses';
async function openAs(browser,role,viewport,deviceOptions){
 const context=await browser.newContext({...deviceOptions,baseURL:base,viewport});
 const page=await context.newPage();
 // The Vercel share credential stays only in a protected initial navigation, never in reports.
 if(env.GARCILOGA_COMPANY_COURSE_QA_SHARE){
  await page.goto('/login?_vercel_share='+encodeURIComponent(env.GARCILOGA_COMPANY_COURSE_QA_SHARE));
 }
 const response=await page.goto('/login');
 expect(response?.status()).toBe(200);
 await page.locator('input[name="email"]').fill(identities[role].email);
 await page.locator('input[name="password"]').fill(identities[role].password);
 const login=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');
 await page.locator('form button[type="submit"]').click();
 expect((await login).status()).toBe(200);
 return {context,page};
}
test('team leader creates, admin publishes, employee reads, other organization blocked',async({browser},info)=>{
 const {defaultBrowserType,...deviceOptions}=devices[info.project.name==='android'?'Pixel 7':'Desktop Chrome'];
 const viewport=info.project.name==='android'?{width:390,height:844}:{width:1365,height:900};
 const opened=[];
 let courseId='';
 const title='E2E Formación empresarial '+randomUUID().slice(0,8);
 try{
  const manager=await openAs(browser,'manager',viewport,deviceOptions);opened.push(manager.context);
  const page=manager.page;
  await test.step('team leader creates private draft',async()=>{
   await page.goto(courseBase());
   await expect(page.getByRole('heading',{name:'Cursos de tu empresa'})).toBeVisible();
   const form=page.locator('form:has(input[name="action"][value="create"])');
   await form.locator('[name="title"]').fill(title);
   await form.locator('[name="summary"]').fill('Prueba QA de formación privada con aprobaciones y gestión de permisos por equipo.');
   await form.getByRole('button',{name:'Crear borrador'}).click();
   await expect(page).toHaveURL(/\/company-courses\/[a-f0-9-]{36}/);
   courseId=new URL(page.url()).pathname.split('/').at(-1);
  });
  await test.step('manager saves course material and submits independent review',async()=>{
   const form=page.locator('form:has(input[name="action"][value="save"])');
   await form.locator('[name="lesson_title"]').first().fill('Atender un caso real');
   await form.locator('[name="lesson_body"]').first().fill('Revisa el caso, documenta el contexto, valida la solución y registra el seguimiento posterior.');
   await form.locator('[name="lesson_minutes"]').first().fill('20');
   await form.getByRole('button',{name:'Guardar borrador'}).click();
   await expect(page).toHaveURL(/done=save/);
   await page.getByRole('button',{name:'Enviar curso a revisión empresarial'}).click();
   await expect(page).toHaveURL(/done=submit/);
   await expect(page.getByText('Pendiente de aprobación')).toBeVisible();
   await expect(page.getByRole('button',{name:'Aprobar y publicar para la empresa'})).toHaveCount(0);
  });
  const outsider=await openAs(browser,'outsider',viewport,deviceOptions);opened.push(outsider.context);
  await test.step('other company cannot open private course',async()=>{
   const response=await outsider.page.goto(courseBase()+'/'+courseId);
   expect(response?.status()).toBe(404);
   await expect(outsider.page.getByText(title)).toHaveCount(0);
  });
  const admin=await openAs(browser,'admin',viewport,deviceOptions);opened.push(admin.context);
  await test.step('company admin sees lessons and publishes without self approval',async()=>{
   const response=await admin.page.goto(courseBase()+'/'+courseId);
   expect(response?.status()).toBe(200);
   await expect(admin.page.getByText('Atender un caso real')).toBeVisible();
   await admin.page.getByRole('button',{name:'Aprobar y publicar para la empresa'}).click();
   await expect(admin.page).toHaveURL(/done=publish/);
   await expect(admin.page.getByText('Publicado',{exact:true})).toBeVisible();
  });
  const learner=await openAs(browser,'learner',viewport,deviceOptions);opened.push(learner.context);
  await test.step('unassigned learner cannot read published course',async()=>{
   const response=await learner.page.goto(courseBase()+'/'+courseId);
   expect(response?.status()).toBe(404);
  });
  await test.step('manager assigns only authorized learner',async()=>{
   await page.goto(courseBase()+'/'+courseId);
   const form=page.locator('form:has(input[name="action"][value="assign"])');
   await form.locator('[name="due_date"]').fill(new Date(Date.now()+30*86400000).toISOString().slice(0,10));
   await form.locator('input[name="target"][value="'+learnerId+'"]').check();
   await form.getByRole('button',{name:'Asignar curso'}).click();
   await expect(page).toHaveURL(/done=assigned/);
   await expect(page.getByText('0 de 1 lecciones leídas')).toBeVisible();
   await page.screenshot({path:info.outputPath('manager-course-'+info.project.name+'.png'),fullPage:true});
  });
  await test.step('assigned employee reads lesson and manager sees count',async()=>{
   const response=await learner.page.goto(courseBase()+'/'+courseId);
   expect(response?.status()).toBe(200);
   await expect(learner.page.getByText('Atender un caso real')).toBeVisible();
   await learner.page.getByRole('button',{name:'Marcar como leída'}).click();
   await expect(learner.page.getByText(/1 de 1 lecciones/)).toBeVisible();
   await learner.page.screenshot({path:info.outputPath('learner-course-'+info.project.name+'.png'),fullPage:true});
   await page.reload();
   await expect(page.getByText('1 de 1 lecciones leídas')).toBeVisible();
  });
  await test.step('manager revokes course; learner loses access',async()=>{
   await page.getByRole('button',{name:'Retirar'}).first().click();
   await expect(page).toHaveURL(/done=revoked/);
   const response=await learner.page.goto(courseBase()+'/'+courseId);
   expect(response?.status()).toBe(404);
  });
 } finally {
  await Promise.all(opened.map(ctx=>ctx.close()));
  // This suite creates disposable content in QA; the QA cleanup tool must remove these
  // courses after evidence capture. No production credentials or production targets are allowed.
 }
});
