// Local: synthetic Auth + real PGlite. Remote: protected QA Preview + real Supabase Auth/PostgreSQL.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {RELEASE_FIXTURE_LOGIN} from '../release-supabase-fixture.mjs';
const output=process.env.PM2_QA_REPORT_DIR??'reports/qa-academy';fs.mkdirSync(output,{recursive:true});
const remote=process.env.PM2_QA_REMOTE==='1';
const credentials=remote?JSON.parse(fs.readFileSync(process.env.PM2_QA_IDENTITIES,'utf8')):null;
const access=remote?JSON.parse(fs.readFileSync(process.env.PM2_QA_ACCESS,'utf8')):null;
const base=remote?new URL(access.baseUrl).origin:'http://localhost:3295';
if(remote&&(!base.endsWith('.vercel.app')||!access.share))throw Error('Missing isolated Preview access');
const engine=process.env.PM2_QA_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch({headless:true,...(remote&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const results=[],pages=[];
const redact=message=>{let value=String(message);for(const secret of [access?.share,...(credentials?.people??[]).map(p=>p.password)])if(secret)value=value.replaceAll(secret,'[redacted]').replaceAll(encodeURIComponent(secret),'[redacted]');return value;};
async function check(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS',name);}catch(e){results.push({name,status:'FAIL',message:redact(e.message)});throw e;}}
async function person(role){
 const fixtureEmails={editor:'operacion@release.invalid',reviewer:'revision@release.invalid',learner:'aprendiz@release.invalid',other:'otra@release.invalid'};
 const identity=remote?credentials.people.find(p=>p.role===role):{email:fixtureEmails[role],password:RELEASE_FIXTURE_LOGIN};
 const {email,password}=identity;
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();pages.push(page);
 if(remote){try{await context.request.get(base+'/login?_vercel_share='+encodeURIComponent(access.share));}catch{throw Error('Temporary Preview access could not be established');}}
 await page.goto(base+'/login');await page.waitForLoadState('networkidle');await page.locator('[name=email]').fill('');await page.locator('[name=email]').pressSequentially(email,{delay:10});await page.locator('[name=password]').fill(password);
 assert.ok((await page.locator('[name=email]').inputValue())===email,'Login email changed before submit');
 const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/login'));await page.locator('form button[type=submit]').click();assert.equal((await response).status(),200);
 await page.waitForURL(/\/inicio/);return page;
}
async function click(page,label){await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.getByRole('button',{name:label,exact:true}).click()]);}
let owner,reviewer,learner,other,editorUrl,slug,version;
try{
 await check(remote?'real QA Auth users authenticate through the Preview login form':'synthetic users authenticate through the real login form',async()=>{owner=await person('editor');reviewer=await person('reviewer');learner=await person('learner');other=await person('other');});
 await check('author creates a version with reading prerequisites through the real editor form',async()=>{
  slug='pm2-browser-'+Date.now();await owner.goto(base+'/internal/academic/courses');await owner.locator('[name=slug]').fill(slug);await click(owner,'Crear borrador');editorUrl=owner.url().split('?')[0];
  await owner.locator('[name=title]').fill('Curso QA con prerrequisitos');await owner.locator('[name=summary]').fill('Contenido sintético de QA para comprobar bloqueos de lectura.');await owner.locator('[name=audience]').fill('Personas de QA');
  await owner.locator('[name=module_title]').first().fill('Módulo de prueba');await owner.locator('[name=module_body]').first().fill('## Primera | 5\nCONTENIDO_PRIMERO_QA Una introducción suficientemente larga.\n\n## Segunda | 5\nCONTENIDO_SEGUNDO_QA Un caso suficientemente largo.\n\n## Tercera | 5\nCONTENIDO_TERCERO_QA Un cierre suficientemente largo.');
  await owner.locator('[name=prerequisites]').fill('1.2 <- 1.1\n1.3 <- 1.2');await click(owner,'Guardar borrador');assert.match(owner.url(),/saved=1/);
 });
 await check('reviewer sees rules and author cannot approve their own version',async()=>{
  await click(owner,'Enviar a revisión');assert.equal(await owner.getByRole('button',{name:'Aprobar',exact:true}).count(),0);
  await reviewer.goto(editorUrl);assert.match(await reviewer.locator('pre').textContent(),/1\.3 <- 1\.2/);await click(reviewer,'Aprobar');await click(reviewer,'Publicar versión');assert.match(reviewer.url(),/done=publish/);
 });
 const course=()=>`${base}/courses/${slug}`;
 await check('direct navigation and a forged read cannot bypass prerequisites',async()=>{
  await learner.goto(course()+'?m=0&l=2');assert.equal(await learner.locator('.published-course-body').count(),0);assert.equal(await learner.getByRole('button',{name:'Marcar como leída',exact:true}).count(),0);
  await learner.goto(course());version=await learner.locator('[name=version_id]').inputValue();
  const r=await learner.request.post(base+'/api/courses/read',{headers:{Origin:base},form:{slug,version_id:version,module:'0',lesson:'2',action:'read'},maxRedirects:0});assert.equal(r.status(),303);assert.match(r.headers().location,/PREREQUISITES_REQUIRED/);
 });
 await check('reading ancestors unlocks the third lesson and unmarking relocks it',async()=>{
  await click(learner,'Marcar como leída');await learner.goto(course()+'?m=0&l=1');await click(learner,'Marcar como leída');await learner.goto(course()+'?m=0&l=2');assert.match(await learner.locator('.published-course-body').textContent(),/CONTENIDO_TERCERO_QA/);await click(learner,'Marcar como leída');
  await learner.goto(course());await click(learner,'Marcar como pendiente');await learner.goto(course()+'?m=0&l=2');assert.equal(await learner.locator('.published-course-body').count(),0);
 });
 await check('another learner cannot inherit readings and cannot open the editor',async()=>{
  await other.goto(course()+'?m=0&l=2');assert.equal(await other.locator('.published-course-body').count(),0);await other.goto(editorUrl);assert.ok(!other.url().startsWith(editorUrl));
 });
 if(!remote)await check('progress-read failure keeps locked body absent from HTML',async()=>{
  await learner.request.post('http://127.0.0.1:5495/__qa/reads-outage?enabled=1');
  try{const response=await learner.goto(course()+'?m=0&l=2');assert.equal(await learner.locator('.published-course-body').count(),0);assert.ok(!(await response.text()).includes('CONTENIDO_TERCERO_QA'));}
  finally{await learner.request.post('http://127.0.0.1:5495/__qa/reads-outage?enabled=0');}
 });
 await check('six viewport widths keep the editor and locked course within the page',async()=>{
  for(const width of [320,360,390,412,768,1440]){
   await owner.setViewportSize({width,height:900});await owner.goto(editorUrl);assert.ok(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'editor overflow at '+width);
   await learner.setViewportSize({width,height:900});await learner.goto(course()+'?m=0&l=2');assert.ok(await learner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'course overflow at '+width);
   await learner.screenshot({path:`${output}/locked-${width}.png`,fullPage:true});
  }
 });
 await check('newly published version does not reuse old progress',async()=>{
  await owner.goto(editorUrl);await click(owner,'Guardar borrador');await click(owner,'Enviar a revisión');await reviewer.goto(editorUrl);await click(reviewer,'Aprobar');await click(reviewer,'Publicar versión');
  await learner.goto(course()+'?m=0&l=2');assert.equal(await learner.locator('.published-course-body').count(),0);assert.match(await learner.locator('.published-course-progress').textContent(),/0 de 3/);
 });
}catch(error){throw new Error(redact(error.message));}finally{
 for(const p of pages)if(!p.isClosed())await p.screenshot({path:`${output}/final-${pages.indexOf(p)}.png`,fullPage:true}).catch(()=>{});
 await browser.close();fs.writeFileSync(`${output}/result.json`,JSON.stringify({scope:remote?'protected Vercel Preview, real Supabase QA Auth and PostgreSQL':'real browser/Next routes/PGlite with synthetic Auth; not remote Supabase login',browser:process.env.PM2_QA_BROWSER??'chromium',base:remote?base:'local',results},null,2)+'\n');
}
