// Browser -> real Next routes -> real PGlite. Auth personas are synthetic, never Supabase Auth.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {RELEASE_FIXTURE_LOGIN} from '../release-supabase-fixture.mjs';
const output=process.env.PM2_QA_REPORT_DIR??'reports/qa-academy';fs.mkdirSync(output,{recursive:true});
const browser=await chromium.launch({headless:true});
const results=[],pages=[];
async function check(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS',name);}catch(e){results.push({name,status:'FAIL',message:e.message});throw e;}}
async function person(email){
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();pages.push(page);
 await page.goto('http://localhost:3295/login');await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(RELEASE_FIXTURE_LOGIN);
 const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/login'));await page.locator('form button[type=submit]').click();assert.equal((await response).status(),200);
 await page.waitForURL(/\/inicio/);return page;
}
async function click(page,label){await page.getByRole('button',{name:label,exact:true}).click();await page.waitForLoadState('networkidle');}
let owner,reviewer,learner,other,editorUrl,slug,version;
try{
 await check('synthetic users authenticate through the real login form',async()=>{owner=await person('operacion@release.invalid');reviewer=await person('revision@release.invalid');learner=await person('aprendiz@release.invalid');other=await person('otra@release.invalid');});
 await check('author creates a version with reading prerequisites through the real editor form',async()=>{
  slug='pm2-browser-'+Date.now();await owner.goto('http://localhost:3295/internal/academic/courses');await owner.locator('[name=slug]').fill(slug);await click(owner,'Crear borrador');editorUrl=owner.url().split('?')[0];
  await owner.locator('[name=title]').fill('Curso QA con prerrequisitos');await owner.locator('[name=summary]').fill('Contenido sintético de QA para comprobar bloqueos de lectura.');await owner.locator('[name=audience]').fill('Personas de QA');
  await owner.locator('[name=module_title]').first().fill('Módulo de prueba');await owner.locator('[name=module_body]').first().fill('## Primera | 5\nCONTENIDO_PRIMERO_QA Una introducción suficientemente larga.\n\n## Segunda | 5\nCONTENIDO_SEGUNDO_QA Un caso suficientemente largo.\n\n## Tercera | 5\nCONTENIDO_TERCERO_QA Un cierre suficientemente largo.');
  await owner.locator('[name=prerequisites]').fill('1.2 <- 1.1\n1.3 <- 1.2');await click(owner,'Guardar borrador');assert.match(owner.url(),/saved=1/);
 });
 await check('reviewer sees rules and author cannot approve their own version',async()=>{
  await click(owner,'Enviar a revisión');assert.equal(await owner.getByRole('button',{name:'Aprobar',exact:true}).count(),0);
  await reviewer.goto(editorUrl);assert.match(await reviewer.locator('pre').textContent(),/1\.3 <- 1\.2/);await click(reviewer,'Aprobar');await click(reviewer,'Publicar versión');assert.match(reviewer.url(),/done=publish/);
 });
 const course=()=>`http://localhost:3295/courses/${slug}`;
 await check('direct navigation and a forged read cannot bypass prerequisites',async()=>{
  await learner.goto(course()+'?m=0&l=2');assert.equal(await learner.locator('.published-course-body').count(),0);assert.equal(await learner.getByRole('button',{name:'Marcar como leída',exact:true}).count(),0);
  await learner.goto(course());version=await learner.locator('[name=version_id]').inputValue();
  const r=await learner.request.post('http://localhost:3295/api/courses/read',{headers:{Origin:'http://localhost:3295'},form:{slug,version_id:version,module:'0',lesson:'2',action:'read'},maxRedirects:0});assert.equal(r.status(),303);assert.match(r.headers().location,/PREREQUISITES_REQUIRED/);
 });
 await check('reading ancestors unlocks the third lesson and unmarking relocks it',async()=>{
  await click(learner,'Marcar como leída');await learner.goto(course()+'?m=0&l=1');await click(learner,'Marcar como leída');await learner.goto(course()+'?m=0&l=2');assert.match(await learner.locator('.published-course-body').textContent(),/CONTENIDO_TERCERO_QA/);await click(learner,'Marcar como leída');
  await learner.goto(course());await click(learner,'Marcar como pendiente');await learner.goto(course()+'?m=0&l=2');assert.equal(await learner.locator('.published-course-body').count(),0);
 });
 await check('another learner cannot inherit readings and cannot open the editor',async()=>{
  await other.goto(course()+'?m=0&l=2');assert.equal(await other.locator('.published-course-body').count(),0);await other.goto(editorUrl);assert.ok(!other.url().startsWith(editorUrl));
 });
 await check('progress-read failure keeps locked body absent from HTML',async()=>{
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
}finally{
 for(const p of pages)if(!p.isClosed())await p.screenshot({path:`${output}/final-${pages.indexOf(p)}.png`,fullPage:true}).catch(()=>{});
 await browser.close();fs.writeFileSync(`${output}/result.json`,JSON.stringify({scope:'real browser/Next routes/PGlite with synthetic Auth; not remote Supabase login',results},null,2)+'\n');
}
