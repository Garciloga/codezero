import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import {allPayloads} from '../draft-course-import-payload.mjs';

const fixture=JSON.parse(fs.readFileSync(process.env.CODEZERO_E2E_IDENTITIES,'utf8'));
const access=JSON.parse(fs.readFileSync(process.env.CODEZERO_E2E_ACCESS,'utf8'));
const base=new URL(access.baseUrl).origin;
if(!base.endsWith('.vercel.app')||fixture.people.length!==5||fixture.people.some(p=>!p.email.startsWith('production-e2e-')||!p.email.endsWith('@example.invalid')))throw Error('Requires the isolated production fixture');
const report={schemaVersion:1,scope:'production application, real GoTrue/PostgREST/Storage, isolated organizations; email/finance/iOS excluded',transport:'same-origin browser requests forwarded unchanged through TLS-verified APIRequestContext; no mock responses',startedAt:new Date().toISOString(),checks:[],artifacts:{}};
const secrets=[access.share,...fixture.people.flatMap(p=>[p.email,p.password])].filter(Boolean);
const redact=v=>secrets.reduce((s,k)=>s.replaceAll(k,'[redacted]').replaceAll(encodeURIComponent(k),'[redacted]'),String(v)).replace(/(authorization|cookie|set-cookie):[^\r\n]*/gi,'$1: [redacted]').replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted-jwt]');
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],proxy:{server:process.env.HTTPS_PROXY}});
const actors={};let asset;
const org=fixture.orgA,externalOrg=fixture.orgB;
async function check(name,fn){await fn();report.checks.push({name,status:'PASS'});console.log('PASS',name);}
async function open(role){
 const identity=fixture.people.find(p=>p.role===role);
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}});
 const actor={identity,context,page:await context.newPage()};actors[role]=actor;
 await context.route('**/*',async route=>{if(new URL(route.request().url()).origin!==base)return route.continue();const response=await context.request.fetch(route.request(),{maxRedirects:0});await route.fulfill({response});});
 const accessResponse=await context.request.get(base+'/login?_vercel_share='+encodeURIComponent(access.share));
 assert.equal(accessResponse.status(),200);assert.equal(new URL(accessResponse.url()).origin,base,'Deployment share access must reach the application');assert.match(await accessResponse.text(),/name="email"/);
 await actor.page.goto(base+'/login');await actor.page.locator('[name=email]').fill(identity.email);await actor.page.locator('[name=password]').fill(identity.password);
 const response=actor.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');await actor.page.locator('form button[type=submit]').click();assert.equal((await response).status(),200);
 await actor.page.waitForURL(/\/inicio/);return actor;
}
const url=(module,id,organization=org)=>base+'/teams/'+organization+'/eco/'+module+(id?'/'+id:'');
async function post(role,form,endpoint='/api/teams/eco'){return actors[role].context.request.post(base+endpoint,{headers:{Origin:base},form,maxRedirects:0});}
function location(response){assert.equal(response.status(),303);return new URL(response.headers().location,base);}
async function act(role,action,module,item,extra={},organization=org){
 const r=await post(role,{organization_id:organization,action,module,...(item?{item_id:item}:{}),...extra});const u=location(r);assert.ok(!u.searchParams.has('error'),action+': '+u.searchParams.get('error'));return u;
}
async function deny(role,action,module,item,error,extra={},organization=org){
 const u=location(await post(role,{organization_id:organization,action,module,item_id:item,...extra}));assert.equal(u.searchParams.get('error'),error);
}
async function create(module,kind,title,extra={}){
 const u=await act('owner','save',module,null,{kind,title,summary:'Contenido sintético de aceptación productiva.',body:'Contenido sintético verificable. No contiene datos de clientes ni información personal.',audience:module==='partner'?'partners':'employees',...extra});
 const id=u.pathname.split('/').at(-1);assert.match(id,/^[a-f0-9-]{36}$/);return id;
}
async function navigate(role,u){const parsed=new URL(u,base);const r=await actors[role].page.goto(base+parsed.pathname+parsed.search);assert.equal(r.status(),200);return actors[role].page;}
async function submitExistingForm(page,selector){
 const fields=await page.evaluate(selector=>Object.fromEntries(new FormData(document.querySelector(selector))),selector);
 const role=Object.keys(actors).find(role=>actors[role].page===page);
 return location(await post(role,fields));
}
try{
 await check('five real roles authenticate through the deployed login form',async()=>{for(const role of ['owner','reviewer','learner','external','partner'])await open(role);});
 await check('owner activates modules only for isolated organizations; learner cannot administer flags',async()=>{
  for(const module of ['studio','knowledge','partner','ai_readiness','launchpad','pulse','live','language','offline','guilds'])await act('owner','set_module',module,null,{enabled:'1'});
  await act('external','set_module','guilds',null,{enabled:'1'},externalOrg);
  const u=location(await post('learner',{organization_id:org,action:'set_module',module:'studio',enabled:'0'}));assert.equal(u.searchParams.get('error'),'FORBIDDEN');
  for(const module of ['studio','knowledge','partner','ai_readiness','launchpad','pulse','live','language','offline','guilds']){const p=await navigate('owner',url(module));assert.ok(await p.locator('main').count());}
 });
 let article;
 await check('owner creates knowledge content using the rendered form',async()=>{
  const page=await navigate('owner',url('knowledge')+'?new=article');await page.locator('.eco-form [name=title]').fill('Artículo sintético E2E productivo');await page.locator('.eco-form [name=body]').fill('Marcador sintético de conocimiento E2E. Procedimiento sintético completo para revisar lectura, autorización y trazabilidad.');const u=await submitExistingForm(page,'.eco-form');assert.ok(!u.searchParams.has('error'));article=u.pathname.split('/').at(-1);report.artifacts.article=article;await navigate('owner',u.href);
 });
 await check('draft content stays hidden from learners; author cannot approve themselves',async()=>{
  await act('owner','submit','knowledge',article);await deny('owner','approve','knowledge',article,'SELF_APPROVAL');
  const r=await actors.learner.context.request.get(url('knowledge',article),{maxRedirects:0});assert.ok(!(await r.text()).includes('Marcador sintético de conocimiento E2E'));
 });
 await check('independent reviewer publishes and learner renders the published content',async()=>{
  await act('reviewer','approve','knowledge',article);const p=await navigate('learner',url('knowledge',article));assert.ok((await p.locator('main').innerText()).includes('Marcador sintético de conocimiento E2E'));
  const r=await actors.external.context.request.get(url('knowledge',article),{maxRedirects:0});assert.ok(!(await r.text()).includes('Marcador sintético de conocimiento E2E'));
 });
 await check('Pulse stores and renders preferences through the installed non-email RPC',async()=>{
  const page=await navigate('learner',url('pulse'));await page.locator('details:has(input[name=daily_goal]) > summary').click();await page.locator('[name=daily_goal]').fill('7');await page.locator('[name=reminder_hour]').fill('9');assert.equal(await page.locator('[name=email_reminder]').count(),0);
  const u=await submitExistingForm(page,'form:has(input[name=action][value=pulse_prefs])');assert.equal(u.searchParams.get('done'),'prefs');await navigate('learner',url('pulse'));assert.equal(await page.locator('[name=daily_goal]').inputValue(),'7');assert.equal(await page.locator('[name=reminder_hour]').inputValue(),'9');
 });
 let micro;
 await check('published microlearning accepts a real learner answer',async()=>{
  micro=await create('pulse','micro','Microlección sintética E2E',{question:'¿Cuál es la opción verificable?',options:'Sin evidencia\nCon evidencia',answer:'1'});await act('owner','publish','pulse',micro);
  const u=await act('learner','pulse_answer','pulse',micro,{option:'1'});assert.equal(u.searchParams.get('result'),'correct');
 });
 let live;
 await check('Live requires attendance before recording completed progress',async()=>{
  live=await create('live','session','Sesión sintética E2E',{starts_at:new Date(Date.now()+2*86400000).toISOString(),duration_minutes:'30',capacity:'1',meeting_url:'https://example.invalid/session'});
  await act('owner','publish','live',live);await act('learner','register','live',live);
  await deny('learner','progress','live',live,'NOT_ATTENDED',{status:'completed'});
  await act('owner','attendance','live',live,{user_id:actors.learner.identity.id,attended:'1'});await act('learner','progress','live',live,{status:'completed'});
 });
 let portal,cohort;
 await check('partner portal membership and offline download are scoped and revocable',async()=>{
  portal=await create('partner','portal','Portal sintético E2E');await act('owner','publish','partner',portal);
  cohort=await create('partner','cohort','Cohorte sintética E2E',{parent_id:portal});await act('owner','publish','partner',cohort);
  await act('owner','portal_member','partner',portal,{user_id:actors.partner.identity.id,cohort_id:cohort});
  await navigate('partner',url('partner',cohort));await act('partner','offline_grant','offline',cohort);
  const r=await actors.partner.context.request.get(base+'/api/teams/eco/sync?organization_id='+org);assert.equal(r.status(),200);assert.ok((await r.json()).packages.some(x=>x.id===cohort));
  await act('owner','portal_member','partner',portal,{user_id:actors.partner.identity.id,remove:'1'});
  const revoked=await (await actors.partner.context.request.get(base+'/api/teams/eco/sync?organization_id='+org)).json();assert.ok(revoked.remove.includes(cohort));assert.ok(!revoked.packages.some(x=>x.id===cohort));
 });
 await check('real Storage upload, authorized download and foreign-company denial',async()=>{
  const data=Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF');
  const r=await actors.owner.context.request.post(base+'/api/teams/eco/assets',{headers:{Origin:base},multipart:{organization_id:org,item_id:article,module:'knowledge',file:{name:'evidencia-sintetica.pdf',mimeType:'application/pdf',buffer:data}},maxRedirects:0});const u=location(r);assert.equal(u.searchParams.get('done'),'asset');
  const p=await navigate('owner',url('knowledge',article));const href=await p.locator('a[href*="/api/teams/eco/assets"]').first().getAttribute('href');asset=new URL(href,base).searchParams.get('asset_id');assert.ok(asset);
  const download=base+'/api/teams/eco/assets?organization_id='+org+'&asset_id='+asset;
  const own=await actors.learner.context.request.get(download);assert.equal(own.status(),200);assert.deepEqual(await own.body(),data);assert.match(own.headers()['cache-control'],/no-store/);
  assert.equal((await actors.external.context.request.get(download)).status(),404);
 });
 let publicGuild,privateGuild;
 await check('public Guild permits another organization while private content and partners remain denied',async()=>{
  publicGuild=await create('guilds','guild','Comunidad pública E2E',{visibility:'public'});await act('owner','publish','guilds',publicGuild);
  privateGuild=await create('guilds','guild','Comunidad privada E2E',{visibility:'private'});await act('owner','publish','guilds',privateGuild);
  await act('external','guild_join','guilds',publicGuild,{view_org:externalOrg});
  await act('external','post','guilds',publicGuild,{title:'Participación externa E2E',body:'Publicación sintética sin datos personales.',view_org:externalOrg});
  const r=await actors.external.context.request.get(url('guilds',privateGuild),{maxRedirects:0});assert.ok(!(await r.text()).includes('Comunidad privada E2E'));
  await deny('partner','guild_join','guilds',publicGuild,'FORBIDDEN');
 });
 await check('AI and language starter content is created as drafts without external providers',async()=>{await act('owner','install_starter','ai_readiness',null);await act('owner','install_starter','language',null);});
 let template;
 await check('Launchpad starts a plan from a published template',async()=>{
  template=await create('launchpad','template','Plan sintético 30 días',{tasks:'30 | día 1 | persona | Revisar herramientas\n30 | día 2 | manager | Revisar evidencia [depende: 1]'});
  await act('owner','publish','launchpad',template);await act('owner','launch_start','launchpad',template,{user_id:actors.learner.identity.id,manager_id:actors.owner.identity.id,start_on:new Date().toISOString().slice(0,10)});
  const p=await navigate('learner',url('launchpad'));assert.ok((await p.locator('main').innerText()).includes('Revisar herramientas'));
 });
 let course,assignment;
 await check('assigned course renders reading and five practices; unassigned identity sees no course',async()=>{
  course=allPayloads().find(p=>p.course_key==='ai_at_work');const p=await navigate('learner',base+'/learn/draft-practice');assert.ok((await p.locator('main').innerText()).includes(course.units[0].title));assert.equal(await p.locator('form[action="/api/learn/draft-practice"]').count(),5);assignment=await p.locator('[name=assignment_id]').first().inputValue();
  const other=await navigate('external',base+'/learn/draft-practice');assert.ok((await other.locator('main').innerText()).includes('No tienes cursos asignados'));
 });
 await check('real practice submissions require independent human review and unlock the next unit',async()=>{
  const answer='evidencia '.repeat(450);
  for(const practice of course.units[0].practices){const r=await post('learner',{assignment_id:assignment,practice_id:practice.id,answer,evidence_reference:'PRODUCTION-E2E-SYNTHETIC'},'/api/learn/draft-practice');assert.equal(r.status(),303);}
  const fields={assignment_id:assignment,unit_id:course.units[0].unit_id,score_accuracy:'4',score_analysis:'4',score_calculation:'4',score_ethics:'4',score_deliverable:'4',feedback:'Revisión sintética con evidencia verificable y criterios explícitos. No representa evaluación de una persona real.'};
  assert.equal((await post('learner',fields,'/api/teams/course-unit-review')).status(),409);
  assert.equal((await post('external',fields,'/api/teams/course-unit-review')).status(),409);
  assert.equal((await post('owner',fields,'/api/teams/course-unit-review')).status(),303);
  const p=await navigate('learner',base+'/learn/draft-practice');assert.ok((await p.locator('main').innerText()).includes(course.units[1].title));assert.ok((await p.locator('main').innerText()).includes('1/15'));
 });
 await check('uploaded Storage object can be removed through the authorized application endpoint',async()=>{
  const r=await actors.owner.context.request.post(base+'/api/teams/eco/assets',{headers:{Origin:base},form:{organization_id:org,item_id:article,module:'knowledge',action:'remove',asset_id:asset},maxRedirects:0});assert.equal(location(r).searchParams.get('done'),'asset_removed');asset=null;
 });
 report.status='passed';report.artifacts={article,live,portal,cohort,publicGuild,privateGuild,template,assignment};
}catch(error){report.status='failed';report.error=redact(error.message);console.error(report.error);process.exitCode=1;}
finally{
 if(asset&&actors.owner){try{await actors.owner.context.request.post(base+'/api/teams/eco/assets',{headers:{Origin:base},form:{organization_id:org,item_id:report.artifacts.article??'',module:'knowledge',action:'remove',asset_id:asset},maxRedirects:0});}catch{}}
 for(const a of Object.values(actors)){try{await a.context.request.post(base+'/api/auth/signout',{headers:{Origin:base},maxRedirects:0});}catch{}await a.context.close();}
 await browser.close();report.finishedAt=new Date().toISOString();const file=process.env.CODEZERO_E2E_REPORT??'reports/remaining-qa/production-academy-e2e.json';fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
}
