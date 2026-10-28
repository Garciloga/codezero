import fs from 'node:fs';
import {dirname,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const access=JSON.parse(fs.readFileSync(process.env.CODEZERO_E2E_ACCESS,'utf8'));
const people=JSON.parse(fs.readFileSync(process.env.CODEZERO_E2E_IDENTITIES,'utf8')).people;
const base=new URL(access.baseUrl).origin;
if(!base.endsWith('.vercel.app')||people.length!==2||people.some(p=>!p.email.startsWith('production-e2e-')||!p.email.endsWith('@example.invalid')))throw Error('Requires the isolated production test identities');
const output=process.env.CODEZERO_E2E_REPORT??'reports/remaining-qa/production-real-session.json';
const secrets=[access.share,...people.flatMap(p=>[p.password,p.email])].filter(Boolean);
const redact=value=>secrets.reduce((s,v)=>s.replaceAll(v,'[redacted]').replaceAll(encodeURIComponent(v),'[redacted]'),String(value)).replace(/(authorization|cookie|set-cookie):[^\r\n]*/gi,'$1: [redacted]').replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted-jwt]');
const report={schemaVersion:1,scope:'deployed production application + real GoTrue sessions + real PostgREST profiles; no academic activation',transport:'Browser requests forwarded unchanged through the TLS-verified Playwright APIRequestContext; no response mocks and no certificate verification disabled',base,startedAt:new Date().toISOString(),checks:[],academicFlow:'not-tested-feature-disabled'};
const browser=await chromium.launch({executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const contexts=[];
async function check(name,fn){await fn();report.checks.push({name,status:'PASS'});console.log('PASS',name);}
async function context(){
 const c=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});contexts.push(c);
 // The managed proxy CA is trusted by APIRequestContext, but Chromium's certificate
 // store can differ. Preserve TLS validation and the real remote response while
 // forwarding same-origin browser traffic through that verified transport.
 await c.route('**/*',async route=>{
  if(new URL(route.request().url()).origin!==base)return route.continue();
  const response=await c.request.fetch(route.request(),{maxRedirects:0});
  await route.fulfill({response});
 });
 const r=await c.request.get(base+'/login?_vercel_share='+encodeURIComponent(access.share));
 assert.equal(r.status(),200,'Deployment protection access');
 return {context:c,page:await c.newPage()};
}
async function login(page,identity,password=identity.password){
 await page.goto(base+'/login');await page.locator('[name=email]').fill(identity.email);await page.locator('[name=password]').fill(password);
 const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');
 await page.locator('form button[type=submit]').click();return (await response).status();
}
let a,b;
try{
 a=await context();b=await context();
 await check('incorrect password rejected by the deployed login form',async()=>{assert.equal(await login(b.page,people[1],'incorrect-production-test-password'),401);});
 await check('real learner authenticates through the deployed login form',async()=>{assert.equal(await login(a.page,people[0]),200);await a.page.waitForURL(/\/inicio(?:\?|$)/);});
 await check('real session cookies exist and survive reload',async()=>{
  const cookies=(await a.context.cookies()).filter(c=>/^sb-.+-auth-token(?:\.\d+)?$/.test(c.name));assert.ok(cookies.length>0);assert.ok(cookies.every(c=>c.sameSite!=='None'));
  const r=await a.page.reload();assert.equal(r.status(),200);assert.match(new URL(a.page.url()).pathname,/^\/inicio/);assert.match(r.headers()['cache-control'],/no-store/);
 });
 await check('profile renders the signed-in real identity',async()=>{const r=await a.page.goto(base+'/profile');assert.equal(r.status(),200);assert.match(new URL(a.page.url()).pathname,/^\/profile/);const html=await a.page.content();assert.ok(html.includes(people[0].email));assert.ok(!html.includes(people[1].email));});
 await check('second real identity remains isolated in another browser context',async()=>{assert.equal(await login(b.page,people[1]),200);await b.page.waitForURL(/\/inicio/);await b.page.goto(base+'/profile');const html=await b.page.content();assert.ok(html.includes(people[1].email));assert.ok(!html.includes(people[0].email));});
 await check('ordinary learner receives a server denial or redirect from administration',async()=>{const r=await a.context.request.get(base+'/admin',{maxRedirects:0});const status=r.status();assert.ok([403,404].includes(status)||([302,303,307,308].includes(status)&&!/^\/admin(?:\/|$)/.test(new URL(r.headers().location,base).pathname)));});
 await check('foreign origin cannot mutate a signed-in profile',async()=>{const r=await a.context.request.post(base+'/api/profile/update',{headers:{Origin:'https://untrusted.example.invalid'},form:{full_name:'Must not be saved'}});assert.equal(r.status(),403);});
 await check('private production pages fit desktop and Android viewport widths',async()=>{for(const width of [320,360,390,412]){await a.page.setViewportSize({width,height:800});for(const path of ['/inicio','/profile']){const r=await a.page.goto(base+path);assert.equal(r.status(),200);assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' width '+width);}}});
 await check('real logout removes the application session and private pages redirect',async()=>{
  await a.page.evaluate(async()=>{await fetch('/api/auth/signout',{method:'POST',credentials:'same-origin',redirect:'manual'});});
  assert.equal((await a.context.cookies()).filter(c=>/^sb-.+-auth-token(?:\.\d+)?$/.test(c.name)).length,0);
  const denied=await a.context.request.get(base+'/inicio',{maxRedirects:0});
  if([302,303,307,308].includes(denied.status()))assert.match(new URL(denied.headers().location,base).pathname,/^\/login/);
  else {assert.equal(denied.status(),200);const html=await denied.text();assert.match(html,/NEXT_REDIRECT[^<]*\/login|http-equiv="refresh"[^>]*\/login/);assert.ok(!html.includes(people[0].email));assert.ok(!html.includes(people[1].email));}
  await a.page.goto(base+'/login');assert.match(new URL(a.page.url()).pathname,/^\/login/);
 });
 report.status='passed';
}catch(error){report.status='failed';report.error=redact(error.message);console.error(report.error);process.exitCode=1;}
finally{
 for(const c of contexts){try{await c.request.post(base+'/api/auth/signout',{headers:{Origin:base},maxRedirects:0});}catch{}await c.close();}
 await browser.close();report.finishedAt=new Date().toISOString();fs.mkdirSync(dirname(resolve(output)),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
}
