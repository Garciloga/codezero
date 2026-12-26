import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {RELEASE_FIXTURE_LOGIN,RELEASE_PERSONAS} from '../release-supabase-fixture.mjs';
import {POSITION_PROGRAMS} from '../../lib/position-curriculum.ts';
// Fixed localhost only: requires academy-browser-fixture.mjs (synthetic Auth + real PGlite).
const base='http://localhost:3295',out='reports/release/cycle-02';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const results=[];const contexts=[];
async function signIn(key,width=1280){
 const context=await browser.newContext({viewport:{width,height:900},locale:'es-MX'});contexts.push(context);
 const page=await context.newPage();page.setDefaultTimeout(15000);await page.goto(base+'/login');
 await page.locator('input[name=email]').fill(key==='reviewer'?'revision@release.invalid':RELEASE_PERSONAS[key].email);
 await page.locator('input[name=password]').fill(RELEASE_FIXTURE_LOGIN);await page.locator('form button[type=submit]').click();await page.waitForURL('**/inicio');return page;
}
async function check(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS '+name);}catch(error){results.push({name,status:'FAIL',error:error.message});console.error('FAILED '+name);for(const context of contexts)for(const page of context.pages()){console.error(page.url());await page.screenshot({path:out+'/failure-'+contexts.indexOf(context)+'.png',fullPage:true}).catch(()=>{});}throw error;}}
async function submit(page,label){const before=page.url();await page.getByRole('button',{name:label,exact:true}).click();await page.waitForURL(url=>url.href!==before);await page.waitForLoadState('domcontentloaded');}
async function courseMap(page){const details=page.locator('.published-course-map');if(!(await details.getAttribute('open')!==null))await details.locator('summary').click();await page.locator('.gx-route-map').waitFor();return page.locator('.gx-route-map');}
let owner,reviewer,slug;
try{
 owner=await signIn('owner');reviewer=await signIn('reviewer');
 await check('all nine professional routes expose only their own real catalog and retain server plan gates',async()=>{
  for(const program of Object.values(POSITION_PROGRAMS)){
   await owner.goto(base+'/positions?position='+program.key);
   const map=owner.locator('.gx-route-map');await map.waitFor();
   await expect(map.locator('select').first().locator('option')).toHaveCount(15);
   const node=map.locator('.gx-route-node').first();await expect(node).toContainText(program.lessons[0].title.es);await node.click();
   const link=map.getByRole('link',{name:'Abrir contenido',exact:true});
   const href=new URL(await link.getAttribute('href'),base);assert.equal(href.searchParams.get('position'),program.key);assert.equal(href.searchParams.get('item'),program.lessons[0].key);
  }
  const free=await signIn('learner');await free.goto(base+'/positions');await free.locator('.gx-route-node').first().click();
  await expect(free.locator('.gx-route-detail')).toContainText('Requiere acceso al programa');
  await free.locator('.gx-route-detail').getByRole('link',{name:'Abrir contenido',exact:true}).click();await expect(free).toHaveURL(/item=position-cs-l1-1/);
  await expect(free.locator('main')).toContainText('Este curso práctico está incluido en Pro y Enterprise');assert.equal(await free.locator('form input[name=action][value=submit]').count(),0);
 });
 await check('professional map preserves pending prerequisites and selection never posts progress',async()=>{
  await owner.goto(base+'/positions?position=project_manager');let posts=0;owner.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/positions'))posts++;});
  const map=owner.locator('.gx-route-map');await map.getByLabel('Etapa o módulo',{exact:true}).selectOption('8');
  const project=map.locator('.gx-route-node').filter({hasText:'Proyecto'}).first();await project.click();await expect(map.locator('.gx-route-detail')).toContainText('Bloqueado por prerrequisito');
  assert.equal(await map.locator('.gx-route-detail ul').first().locator('a').count(),1);
  for(const view of ['Mapa 2D','Mapa espacial 3D','Lista compacta']){await map.getByRole('button',{name:view,exact:true}).click();await map.locator('.gx-route-node').first().click();await expect(map.locator('.gx-route-detail')).toContainText('Requisitos del contenido');}
  assert.equal(posts,0);
 });
 await check('course setup uses existing editorial approval and published version',async()=>{
  slug='route-map-local-'+Date.now();await owner.goto(base+'/internal/academic/courses');await owner.locator('[name=slug]').fill(slug);await submit(owner,'Crear borrador');const editor=owner.url().split('?')[0];
  await owner.locator('[name=title]').fill('Mapa local de aprendizaje');await owner.locator('[name=summary]').fill('Contenido sintético local para validar estados y prerrequisitos del mapa.');await owner.locator('[name=audience]').fill('Personas de QA');
  await owner.locator('[name=module_title]').first().fill('Módulo de prueba');await owner.locator('[name=module_body]').first().fill('## Primera | 5\nLECTURA_UNO Contenido sintético suficientemente largo para la primera lección.\n\n## Segunda | 5\nLECTURA_DOS Contenido sintético suficientemente largo para la segunda lección.\n\n## Tercera | 5\nLECTURA_TRES Contenido sintético suficientemente largo para la tercera lección.');
  await owner.locator('[name=prerequisites]').fill('1.2 <- 1.1\n1.3 <- 1.2');await submit(owner,'Guardar borrador');await submit(owner,'Enviar a revisión');await reviewer.goto(editor);await submit(reviewer,'Aprobar');await submit(reviewer,'Publicar versión');
 });
 for(const width of [320,360,390,412,1280])await check('course map is navigable without overflow or writes at '+width+'px',async()=>{
  const page=await signIn('learner',width);const errors=[];page.on('pageerror',e=>errors.push(e.message));let posts=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/courses/read'))posts++;});
  await page.goto(base+'/courses/'+slug);assert.equal(await page.locator('.gx-route-map').count(),0,'map initializes on demand');
  const map=await courseMap(page);await expect(map.locator('.gx-route-node')).toHaveCount(3);
  await map.locator('.gx-route-node').nth(2).click();await expect(map.locator('.gx-route-detail')).toContainText('Bloqueado por prerrequisito');await expect(map.locator('.gx-route-detail')).toContainText('Segunda');
  for(const view of ['Mapa 2D','Mapa espacial 3D','Lista compacta']){
   await map.getByRole('button',{name:view,exact:true}).click();await map.locator('.gx-route-node').first().click();await expect(map.locator('.gx-route-detail h3')).toHaveText('Primera');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   const control=map.getByRole('button',{name:view,exact:true});await control.hover();
   for(const appearance of ['light','dark']){
    await page.evaluate(value=>document.documentElement.dataset.appearance=value,appearance);
    const ratio=await control.evaluate(element=>{const style=getComputedStyle(element);const rgb=v=>(v.match(/[0-9.]+/g)??[]).slice(0,3).map(Number);const light=v=>rgb(v).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);const a=light(style.color),b=light(style.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
    assert.ok(ratio>=4.5,view+' label contrast in '+appearance+' ratio='+ratio);
   }
   await page.evaluate(()=>document.documentElement.dataset.appearance='light');
  }
  await map.getByLabel('Estado de actividad',{exact:true}).selectOption('pending-review');await expect(map.locator('.gx-route-node')).toHaveCount(0);await map.getByLabel('Estado de actividad',{exact:true}).selectOption('all');
  await map.locator('.gx-route-node').nth(2).click();await map.locator('.gx-route-detail').getByRole('link',{name:'Abrir contenido',exact:true}).click();await expect(page).toHaveURL(/m=0&l=2/);await expect(page.locator('.published-course-body')).toHaveCount(0);
  assert.equal(posts,0);assert.deepEqual(errors,[]);
  const activeMap=await courseMap(page);await activeMap.getByRole('button',{name:'Mapa espacial 3D',exact:true}).click();await page.screenshot({path:out+'/course-'+width+'.png'});
 });
 await check('explicit read updates map while another account stays independent and failed reads stay unknown',async()=>{
  const page=await signIn('learner');await page.goto(base+'/courses/'+slug);await submit(page,'Marcar como leída');const map=await courseMap(page);await expect(map.locator('.gx-route-node').first()).toContainText('Leída');await expect(map.locator('.gx-route-node').nth(1)).toContainText('Disponible');await expect(map.locator('.gx-route-node').nth(2)).toContainText('Bloqueado por prerrequisito');
  await owner.goto(base+'/courses/'+slug);const other=await courseMap(owner);await expect(other.locator('.gx-route-node').first()).toContainText('Disponible');
  await page.request.post('http://127.0.0.1:5495/__qa/reads-outage?enabled=1');try{await page.reload();const unknown=await courseMap(page);await expect(unknown.locator('.gx-route-node').first()).toContainText('Avance no disponible');assert.equal(await unknown.locator('progress').count(),0);await expect(page.locator('.published-course-progress')).toContainText('Avance no disponible');}finally{await page.request.post('http://127.0.0.1:5495/__qa/reads-outage?enabled=0');}
 });
}finally{for(const context of contexts)await context.close();await browser.close();fs.writeFileSync(out+'/browser.json',JSON.stringify({scope:'local Next + synthetic Auth + real PGlite; not remote or physical',results},null,2)+'\n');}
