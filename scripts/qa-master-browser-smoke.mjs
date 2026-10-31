#!/usr/bin/env node
/**
 * QA-only actual Playwright UI certification exercise.
 * Executed only on the QA master preview branch, using an ALREADY READY and
 * independently attested preview (the target SHA differs from this runner SHA).
 * Never contacts production or logs account credentials, cookies, HTML or PII.
 */
import {spawnSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import {chromium} from '@playwright/test';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QA_REF,QA_URL,makeRunId,provisionFixture,cleanupFixture} from '../lib/qa-master/provision.mjs';
import {validatedQAPreview,verifyServerAttestation} from '../lib/qa-master/target.mjs';

const env=process.env,repo=fileURLToPath(new URL('../',import.meta.url));
const branch='feat/nara-qa-master-modular-certification-20261031';
if(env.GARCILOGA_QA_BROWSER_E2E!=='1'){
 console.log('NARA_QA_BROWSER_E2E SKIPPED · explicit QA-only opt-in required');
 process.exit(0);
}
const runnerSha=env.VERCEL_GIT_COMMIT_SHA,targetSha=env.GARCILOGA_QA_BROWSER_TARGET_SHA;
const target=validatedQAPreview({
 GARCILOGA_QA_BASE_URL:env.GARCILOGA_QA_BROWSER_TARGET_URL,
 GARCILOGA_QA_APPROVED_HOST:env.GARCILOGA_QA_BROWSER_TARGET_HOST,
 GARCILOGA_QA_PROJECT_REF:env.CODEZERO_SANDBOX_PROJECT_REF,
 GARCILOGA_QA_DEPLOYMENT_ID:env.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,
 GARCILOGA_QA_DEPLOYMENT_SHA:targetSha,
 GARCILOGA_QA_ENV_CONFIRMED:'1'
},{sha:targetSha,clean:true});
const allowed=env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===branch&&
 env.CODEZERO_ENVIRONMENT==='sandbox'&&env.GARCILOGA_QA_MASTER_ATTEST==='1'&&
 env.NEXT_PUBLIC_SUPABASE_URL===QA_URL&&env.CODEZERO_SANDBOX_PROJECT_REF===QA_REF&&
 /^[a-f0-9]{40}$/i.test(runnerSha??'')&&/^[a-f0-9]{40}$/i.test(targetSha??'')&&
 runnerSha!==targetSha&&target&&typeof env.SUPABASE_SECRET_KEY==='string'&&
 env.SUPABASE_SECRET_KEY.length>20;
if(!allowed){
 console.error('NARA_QA_BROWSER_E2E BLOCKED · QA_BRANCH_OR_TARGET_INVALID');process.exit(2);
}
// The target's own server independently validates its QA secret, DB and SHA.
// Protected previews can require a short-lived Vercel share cookie. Never send
// QA account credentials until the exact target proves its QA project and SHA.
let browser=null,bootstrapCookies=null;
const trustedOidc=env.VERCEL_OIDC_TOKEN??null;
let attested=await verifyServerAttestation(target,targetSha,{oidcToken:trustedOidc});
if(!attested&&!env.GARCILOGA_QA_BROWSER_SHARE_TOKEN)console.log('NARA_QA_PREVIEW_ACCESS OIDC_PRESENT='+Boolean(trustedOidc));
if(!attested&&env.GARCILOGA_QA_BROWSER_SHARE_TOKEN){
 let ctx;
 try{
  browser=await installChromium();
  ctx=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:false});
  await ctx.route('**/*',route=>{
   try{if(new URL(route.request().url()).origin===target.origin&&
     ['GET','HEAD'].includes(route.request().method()))return route.continue();}
   catch{}
   return route.abort();
  });
  const bootstrap=await ctx.newPage();
  const share=target.origin+'/?_vercel_share='+encodeURIComponent(env.GARCILOGA_QA_BROWSER_SHARE_TOKEN);
  await bootstrap.goto(share,{waitUntil:'domcontentloaded',timeout:30000});
  const response=await ctx.request.get(target.origin+'/api/qa-master/attestation',{maxRedirects:0,timeout:12000});
  if(response.status()===200){
   const data=await response.json();
   if(data?.schemaVersion===1&&data?.environment==='qa'&&data?.projectRef===QA_REF&&data?.sha===targetSha){
    bootstrapCookies=await ctx.storageState();attested=true;
   }
  }
 }catch{/* Protection, network, or browser failure always blocks. */}
 finally{await ctx?.close().catch(()=>{});}
}
if(!attested){
 await browser?.close().catch(()=>{});
 console.error('NARA_QA_BROWSER_E2E BLOCKED · TARGET_QA_ATTESTATION_REJECTED');process.exit(2);
}
const admin=createClient(QA_URL,env.SUPABASE_SECRET_KEY,{
 auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
const {error:adminError}=await admin.auth.admin.listUsers({page:1,perPage:1});
if(adminError){
 console.error('NARA_QA_BROWSER_E2E BLOCKED · QA_ADMIN_NOT_AUTHORIZED');process.exit(2);
}
const result={schemaVersion:1,kind:'real-browser-auth',runnerSha,targetSha,
 targetDeploymentId:env.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,startedAt:new Date().toISOString(),
 certified:false,checks:[],teardown:'BLOCKED'};
const record=(id,status,reason)=>result.checks.push({id,status,reason});
let fixture=null;
const profileEmail=async page=>(await page.locator('.profile-page p').filter({hasText:'Email:'})
 .locator('span[translate="no"]').first().textContent({timeout:15000}))?.trim().toLowerCase();
const safePath=(page)=>new URL(page.url()).pathname;
async function browserContext(){
 const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:false,storageState:bootstrapCookies??undefined});
 await context.route('**/*',route=>{
  const r=route.request();let url;
  try{url=new URL(r.url());}catch{return route.abort();}
  if(url.origin!==target.origin)return route.abort();
  const isRead=['GET','HEAD'].includes(r.method());
  const isAuthPost=r.method()==='POST'&&
   ['/api/auth/login','/api/auth/signout'].includes(url.pathname);
  if(!isRead&&!isAuthPost)return route.abort();
  const headers={...r.headers()};
  if(trustedOidc)headers['x-vercel-trusted-oidc-idp-token']=trustedOidc;
  return route.continue({headers});
 });
 return context;
}
async function loggedIn(role){
 const account=fixture.roles.find(x=>x.role===role);
 const ctx=await browserContext(),page=await ctx.newPage();
 let stage='LOGIN_PAGE';
 try{
  const res=await page.goto(target.origin+'/login',{waitUntil:'domcontentloaded',timeout:30000});
  if(res?.status()!==200)throw Error('LOGIN_PAGE_HTTP_'+(res?.status()??0));
  // A server-rendered form is visible before its React submit handler is ready.
  stage='CLIENT_HYDRATION';
  await page.waitForFunction(()=>{
    const form=document.querySelector('#account-panel form');
    return Boolean(form) && Object.keys(form).some(key=>
      key.startsWith('__reactProps') && typeof form[key]?.onSubmit==='function');
  },null,{timeout:30000});
  stage='EMAIL_FIELD';
  await page.locator('form input[name="email"]').fill(account.email);
  stage='PASSWORD_FIELD';
  await page.locator('form input[name="password"]').fill(account.password);
  let authRequestSeen=false,authRequestFailed=false;
  const isLoginRequest=req=>{
    try{const u=new URL(req.url());
      return u.origin===target.origin && u.pathname==='/api/auth/login' && req.method()==='POST';
    }catch{return false;}
  };
  page.on('request',req=>{if(isLoginRequest(req))authRequestSeen=true;});
  page.on('requestfailed',req=>{if(isLoginRequest(req))authRequestFailed=true;});
  stage='LOGIN_RESPONSE';
  let response;
  try{
    [response]=await Promise.all([
      page.waitForResponse(res=>isLoginRequest(res.request()),{timeout:30000}),
      page.locator('form button[type="submit"]').click()
    ]);
  }catch{
    if(!authRequestSeen)throw Error('LOGIN_POST_NOT_SENT');
    if(authRequestFailed)throw Error('LOGIN_POST_NETWORK_FAILED');
    throw Error('LOGIN_POST_NO_RESPONSE');
  }
  if(response.status()!==200)throw Error('LOGIN_HTTP_'+response.status());
  stage='PROFILE_HTTP';
  const profile=await page.goto(target.origin+'/profile',{waitUntil:'domcontentloaded',timeout:30000});
  if(profile?.status()!==200||safePath(page)!=='/profile')throw Error('PROFILE_REDIRECT');
  stage='PROFILE_CACHE';
  if(!/\bno-store\b/i.test(profile.headers()['cache-control']??''))throw Error('PRIVATE_CACHE_POLICY');
  stage='PROFILE_IDENTITY';
  if(await profileEmail(page)!==account.email)throw Error('PROFILE_NOT_CURRENT_USER');
  return {ctx,page,role};
 }catch(e){
  // Only fixed stage, role and allowlisted codes are logged; never raw Playwright
  // errors, request bodies, HTML, email addresses, credentials or shared cookies.
  const known=['LOGIN_POST_NOT_SENT','LOGIN_POST_NETWORK_FAILED','LOGIN_POST_NO_RESPONSE',
    'LOGIN_RESPONSE_WAIT_FAILED','PROFILE_REDIRECT','PRIVATE_CACHE_POLICY','PROFILE_NOT_CURRENT_USER'];
  const safeCode=/^(LOGIN_PAGE_HTTP_|LOGIN_HTTP_)[1-5][0-9]{2}$/.test(e?.message??'')
   ?e.message:known.includes(e?.message)?e.message:
   stage==='CLIENT_HYDRATION'?'CLIENT_HYDRATION_TIMEOUT':'BROWSER_INTERACTION_FAILURE';
  console.warn('NARA_QA_LOGIN_DIAGNOSTIC role='+role+' stage='+stage+' code='+safeCode);
  await ctx.close().catch(()=>{});
  throw Error('QA_LOGIN_'+role+'_'+stage+'_'+safeCode);
 }
}
async function visit(person,path){
 const r=await person.page.goto(target.origin+path,{waitUntil:'domcontentloaded',timeout:30000});
 return {status:r?.status()??0,path:safePath(person.page)};
}
function browserFailureType(e){
 const msg=String(e?.message??e);
 if(/executable (doesn't exist|not found)|browser.*not installed/i.test(msg))return 'EXECUTABLE_MISSING';
 if(/shared librar|libnss|libatk|host system|dependencies/i.test(msg))return 'HOST_LIBRARIES_MISSING';
 if(/permission denied|EACCES|EPERM/i.test(msg))return 'RUNTIME_PERMISSIONS';
 if(/sandbox|no usable sandbox/i.test(msg))return 'BROWSER_SANDBOX_UNAVAILABLE';
 return 'CHROMIUM_LAUNCH_FAILED';
}
async function installChromium(){
 try{return await chromium.launch({headless:true});}
 catch(e){
  console.warn('NARA_QA_CHROMIUM_STAGE INITIAL_'+browserFailureType(e));
  const candidates=[
   resolve(repo,'node_modules/playwright/cli.js'),
   resolve(repo,'node_modules/@playwright/test/cli.js')
  ];
  const cli=candidates.find(existsSync);
  if(!cli)throw Error('CHROMIUM_INSTALLER_CLI_MISSING');
  const p=spawnSync(process.execPath,[cli,'install','chromium'],{
   cwd:repo,encoding:'utf8',timeout:180000,maxBuffer:512000,stdio:'ignore'
  });
  if(p.error?.code==='ETIMEDOUT')throw Error('CHROMIUM_INSTALL_TIMEOUT');
  if(p.status!==0)throw Error('CHROMIUM_INSTALL_FAILED');
  try{return await chromium.launch({headless:true});}
  catch(err){
   console.warn('NARA_QA_CHROMIUM_STAGE AFTER_INSTALL_'+browserFailureType(err));
   throw Error('CHROMIUM_LAUNCH_AFTER_INSTALL_FAILED');
  }
 }
}
let people=[];
try{
 try{browser??=await installChromium();record('chromium','PASS','REAL_BROWSER_STARTED');}
 catch(e){
   const allowed=['CHROMIUM_INSTALLER_CLI_MISSING','CHROMIUM_INSTALL_TIMEOUT','CHROMIUM_INSTALL_FAILED','CHROMIUM_LAUNCH_AFTER_INSTALL_FAILED'];
   const reason=allowed.includes(e?.message)?e.message:'CHROMIUM_UNAVAILABLE';
   record('chromium','BLOCKED',reason);
   throw Error('CHROMIUM_UNAVAILABLE');
  }
 fixture=await provisionFixture(admin,{runId:makeRunId()});
 record('qa-fixtures','PASS','FOUR_TEMP_USERS_TWO_TEMP_ORGS');
 try{
  // Sequential sessions avoid abandoning in-flight logins before fixture teardown
  // and yield one sanitized, actionable failure stage per role.
  for(const role of ['learner','manager','owner','outsider'])people.push(await loggedIn(role));
  record('login-ui','PASS','FOUR_REAL_BROWSER_AUTHENTICATED_IDENTITIES');
 }catch(e){
  const code=/^QA_LOGIN_(learner|manager|owner|outsider)_[A-Z_]+_(?:LOGIN_(?:PAGE_HTTP_|HTTP_)[1-5][0-9]{2}|PROFILE_REDIRECT|PRIVATE_CACHE_POLICY|PROFILE_NOT_CURRENT_USER|BROWSER_INTERACTION_FAILURE)$/.test(e?.message??'')
   ?e.message:'BROWSER_LOGIN_OR_PROFILE_FAILURE';
  record('login-ui','FAIL',code);throw Error('LOGIN_UI_FAILED');
 }
 const person=r=>people.find(p=>p.role===r);
 const orgA=fixture.organizations.find(o=>o.code==='A')?.id;
 const orgB=fixture.organizations.find(o=>o.code==='B')?.id;
 try{
  const owner=await visit(person('owner'),'/admin');
  const learner=await visit(person('learner'),'/admin');
  const outsider=await visit(person('outsider'),'/admin');
  const granted=owner.status===200&&owner.path==='/admin';
  const denied=[learner,outsider].every(x=>[401,403,404].includes(x.status)||x.path!=='/admin');
  record('admin-roles',granted&&denied?'PASS':'FAIL',
   granted&&denied?'OWNER_ALLOWED_OTHERS_DENIED':'ADMIN_ROLE_BOUNDARY_UNEXPECTED');
 }catch{record('admin-roles','FAIL','ADMIN_NAVIGATION_ERROR');}
 try{
  const managerA=await visit(person('manager'),'/teams/'+orgA);
  const outsiderA=await visit(person('outsider'),'/teams/'+orgA);
  const outsiderB=await visit(person('outsider'),'/teams/'+orgB);
  const granted=managerA.status===200&&managerA.path==='/teams/'+orgA&&
   outsiderB.status===200&&outsiderB.path==='/teams/'+orgB;
  const denied=[401,403,404].includes(outsiderA.status)||outsiderA.path!=='/teams/'+orgA;
  record('company-isolation-ui',granted&&denied?'PASS':'FAIL',
   granted&&denied?'SEPARATE_ORGANIZATION_UI_VISIBILITY':'ORGANIZATION_BOUNDARY_UNEXPECTED');
 }catch{record('company-isolation-ui','FAIL','ORGANIZATION_NAVIGATION_ERROR');}
 try{
  const learner=person('learner'),owner=person('owner');
  await visit(learner,'/profile');
  await learner.page.locator('form[action="/api/auth/signout"]').first()
   .getByRole('button',{name:'Cerrar sesión'}).click();
  const post=learner.page.waitForResponse(r=>r.url()===target.origin+'/api/auth/signout',{timeout:15000});
  await learner.page.getByRole('button',{name:'Sí, salir'}).click();
  if((await post).status()!==303)throw Error('SIGNOUT_HTTP');
  const previous=await visit(learner,'/profile');
  const separate=await visit(owner,'/admin');
  const pass=previous.path==='/login'&&separate.status===200&&separate.path==='/admin';
  record('logout-ui',pass?'PASS':'FAIL',
   pass?'LOCAL_LOGOUT_OTHER_SESSION_UNAFFECTED':'LOGOUT_STATE_UNEXPECTED');
 }catch{record('logout-ui','FAIL','LOGOUT_BROWSER_NAVIGATION_ERROR');}
}catch(e){
 if(!result.checks.some(x=>x.status==='FAIL'||x.status==='BLOCKED'))
  record('runner','BLOCKED','UNEXPECTED_QA_BROWSER_FAILURE');
}finally{
 for(const p of people)await p.ctx.close().catch(()=>{});
 await browser?.close().catch(()=>{});
 if(fixture){
  const cleanup=await cleanupFixture(admin,fixture);
  result.teardown=cleanup.ok?'PASS':'FAIL';
  if(!cleanup.ok)record('teardown','FAIL','QA_FIXTURE_CLEANUP_INCOMPLETE');
 }else result.teardown='NO_FIXTURE_CREATED';
}
result.finishedAt=new Date().toISOString();
result.overall=result.checks.every(x=>x.status==='PASS')&&result.teardown==='PASS'?'PASS':
 result.checks.some(x=>x.status==='FAIL')||result.teardown==='FAIL'?'FAIL':'BLOCKED';
// This is NOT a certification. This is a browser test of a prior deployed SHA.
result.certified=false;
const folder=resolve(repo,'reports/qa-master');mkdirSync(folder,{recursive:true});
writeFileSync(resolve(folder,'browser-evidence.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
console.log('NARA_QA_BROWSER_E2E '+result.overall+' · target='+targetSha.slice(0,12)+
 ' · checks='+result.checks.map(x=>x.id+':'+x.status).join(',')+
 ' · cleanup='+result.teardown);
process.exitCode=result.overall==='PASS'?0:2;
)&&typeof form[key]?.onSubmit==='function');
  },null,{timeout:30000});
  stage='EMAIL_FIELD';
  await page.locator('form input[name="email"]').fill(account.email);
  stage='PASSWORD_FIELD';
  await page.locator('form input[name="password"]').fill(account.password);
  let authRequestSeen=false,authResponseSeen=false,authRequestFailed=false;
  const isLoginRequest=req=>{
    try{
      const u=new URL(req.url());
      return u.origin===target.origin&&u.pathname==='/api/auth/login'&&req.method()==='POST';
    }catch{return false;}
  };
  page.on('request',req=>{if(isLoginRequest(req))authRequestSeen=true;});
  page.on('requestfailed',req=>{if(isLoginRequest(req))authRequestFailed=true;});
  page.on('response',res=>{if(isLoginRequest(res.request()))authResponseSeen=true;});
  stage='LOGIN_RESPONSE';
  let response;
  try{
    // Handle the response waiter and click together: if a click fails,
    // the waiter cannot become an unhandled promise rejection later.
    [response]=await Promise.all([
      page.waitForResponse(res=>isLoginRequest(res.request()),{timeout:30000}),
      page.locator('form button[type="submit"]').click()
    ]);
  }catch{
    if(!authRequestSeen)throw Error('LOGIN_POST_NOT_SENT');
    if(authRequestFailed)throw Error('LOGIN_POST_NETWORK_FAILED');
    if(!authResponseSeen)throw Error('LOGIN_POST_NO_RESPONSE');
    throw Error('LOGIN_RESPONSE_WAIT_FAILED');
  }
  const authStatus=response.status();
  if(authStatus!==200)throw Error('LOGIN_HTTP_'+authStatus);
  stage='PROFILE_HTTP';
  const profile=await page.goto(target.origin+'/profile',{waitUntil:'domcontentloaded',timeout:30000});
  if(profile?.status()!==200||safePath(page)!=='/profile')throw Error('PROFILE_REDIRECT');
  stage='PROFILE_CACHE';
  if(!/\bno-store\b/i.test(profile.headers()['cache-control']??''))throw Error('PRIVATE_CACHE_POLICY');
  stage='PROFILE_IDENTITY';
  if(await profileEmail(page)!==account.email)throw Error('PROFILE_NOT_CURRENT_USER');
  return {ctx,page,role};
 }catch(e){
  // Only fixed stage, role and allowlisted codes are logged; never raw Playwright
  // errors, request bodies, HTML, email addresses, credentials or shared cookies.
  const safeCode=/^(LOGIN_PAGE_HTTP_|LOGIN_HTTP_)[1-5][0-9]{2}$/.test(e?.message??'')
   ?e.message
   :['PROFILE_REDIRECT','PRIVATE_CACHE_POLICY','PROFILE_NOT_CURRENT_USER'].includes(e?.message)
     ?e.message:'BROWSER_INTERACTION_FAILURE';
  console.warn('NARA_QA_LOGIN_DIAGNOSTIC role='+role+' stage='+stage+' code='+safeCode);
  await ctx.close().catch(()=>{});
  throw Error('QA_LOGIN_'+role+'_'+stage+'_'+safeCode);
 }
}
async function visit(person,path){
 const r=await person.page.goto(target.origin+path,{waitUntil:'domcontentloaded',timeout:30000});
 return {status:r?.status()??0,path:safePath(person.page)};
}
function browserFailureType(e){
 const msg=String(e?.message??e);
 if(/executable (doesn't exist|not found)|browser.*not installed/i.test(msg))return 'EXECUTABLE_MISSING';
 if(/shared librar|libnss|libatk|host system|dependencies/i.test(msg))return 'HOST_LIBRARIES_MISSING';
 if(/permission denied|EACCES|EPERM/i.test(msg))return 'RUNTIME_PERMISSIONS';
 if(/sandbox|no usable sandbox/i.test(msg))return 'BROWSER_SANDBOX_UNAVAILABLE';
 return 'CHROMIUM_LAUNCH_FAILED';
}
async function installChromium(){
 try{return await chromium.launch({headless:true});}
 catch(e){
  console.warn('NARA_QA_CHROMIUM_STAGE INITIAL_'+browserFailureType(e));
  const candidates=[
   resolve(repo,'node_modules/playwright/cli.js'),
   resolve(repo,'node_modules/@playwright/test/cli.js')
  ];
  const cli=candidates.find(existsSync);
  if(!cli)throw Error('CHROMIUM_INSTALLER_CLI_MISSING');
  const p=spawnSync(process.execPath,[cli,'install','chromium'],{
   cwd:repo,encoding:'utf8',timeout:180000,maxBuffer:512000,stdio:'ignore'
  });
  if(p.error?.code==='ETIMEDOUT')throw Error('CHROMIUM_INSTALL_TIMEOUT');
  if(p.status!==0)throw Error('CHROMIUM_INSTALL_FAILED');
  try{return await chromium.launch({headless:true});}
  catch(err){
   console.warn('NARA_QA_CHROMIUM_STAGE AFTER_INSTALL_'+browserFailureType(err));
   throw Error('CHROMIUM_LAUNCH_AFTER_INSTALL_FAILED');
  }
 }
}
let people=[];
try{
 try{browser??=await installChromium();record('chromium','PASS','REAL_BROWSER_STARTED');}
 catch(e){
   const allowed=['CHROMIUM_INSTALLER_CLI_MISSING','CHROMIUM_INSTALL_TIMEOUT','CHROMIUM_INSTALL_FAILED','CHROMIUM_LAUNCH_AFTER_INSTALL_FAILED'];
   const reason=allowed.includes(e?.message)?e.message:'CHROMIUM_UNAVAILABLE';
   record('chromium','BLOCKED',reason);
   throw Error('CHROMIUM_UNAVAILABLE');
  }
 fixture=await provisionFixture(admin,{runId:makeRunId()});
 record('qa-fixtures','PASS','FOUR_TEMP_USERS_TWO_TEMP_ORGS');
 try{
  // Sequential sessions avoid abandoning in-flight logins before fixture teardown
  // and yield one sanitized, actionable failure stage per role.
  for(const role of ['learner','manager','owner','outsider'])people.push(await loggedIn(role));
  record('login-ui','PASS','FOUR_REAL_BROWSER_AUTHENTICATED_IDENTITIES');
 }catch(e){
  const code=/^QA_LOGIN_(learner|manager|owner|outsider)_[A-Z_]+_(?:LOGIN_(?:PAGE_HTTP_|HTTP_)[1-5][0-9]{2}|PROFILE_REDIRECT|PRIVATE_CACHE_POLICY|PROFILE_NOT_CURRENT_USER|BROWSER_INTERACTION_FAILURE)$/.test(e?.message??'')
   ?e.message:'BROWSER_LOGIN_OR_PROFILE_FAILURE';
  record('login-ui','FAIL',code);throw Error('LOGIN_UI_FAILED');
 }
 const person=r=>people.find(p=>p.role===r);
 const orgA=fixture.organizations.find(o=>o.code==='A')?.id;
 const orgB=fixture.organizations.find(o=>o.code==='B')?.id;
 try{
  const owner=await visit(person('owner'),'/admin');
  const learner=await visit(person('learner'),'/admin');
  const outsider=await visit(person('outsider'),'/admin');
  const granted=owner.status===200&&owner.path==='/admin';
  const denied=[learner,outsider].every(x=>[401,403,404].includes(x.status)||x.path!=='/admin');
  record('admin-roles',granted&&denied?'PASS':'FAIL',
   granted&&denied?'OWNER_ALLOWED_OTHERS_DENIED':'ADMIN_ROLE_BOUNDARY_UNEXPECTED');
 }catch{record('admin-roles','FAIL','ADMIN_NAVIGATION_ERROR');}
 try{
  const managerA=await visit(person('manager'),'/teams/'+orgA);
  const outsiderA=await visit(person('outsider'),'/teams/'+orgA);
  const outsiderB=await visit(person('outsider'),'/teams/'+orgB);
  const granted=managerA.status===200&&managerA.path==='/teams/'+orgA&&
   outsiderB.status===200&&outsiderB.path==='/teams/'+orgB;
  const denied=[401,403,404].includes(outsiderA.status)||outsiderA.path!=='/teams/'+orgA;
  record('company-isolation-ui',granted&&denied?'PASS':'FAIL',
   granted&&denied?'SEPARATE_ORGANIZATION_UI_VISIBILITY':'ORGANIZATION_BOUNDARY_UNEXPECTED');
 }catch{record('company-isolation-ui','FAIL','ORGANIZATION_NAVIGATION_ERROR');}
 try{
  const learner=person('learner'),owner=person('owner');
  await visit(learner,'/profile');
  await learner.page.locator('form[action="/api/auth/signout"]').first()
   .getByRole('button',{name:'Cerrar sesión'}).click();
  const post=learner.page.waitForResponse(r=>r.url()===target.origin+'/api/auth/signout',{timeout:15000});
  await learner.page.getByRole('button',{name:'Sí, salir'}).click();
  if((await post).status()!==303)throw Error('SIGNOUT_HTTP');
  const previous=await visit(learner,'/profile');
  const separate=await visit(owner,'/admin');
  const pass=previous.path==='/login'&&separate.status===200&&separate.path==='/admin';
  record('logout-ui',pass?'PASS':'FAIL',
   pass?'LOCAL_LOGOUT_OTHER_SESSION_UNAFFECTED':'LOGOUT_STATE_UNEXPECTED');
 }catch{record('logout-ui','FAIL','LOGOUT_BROWSER_NAVIGATION_ERROR');}
}catch(e){
 if(!result.checks.some(x=>x.status==='FAIL'||x.status==='BLOCKED'))
  record('runner','BLOCKED','UNEXPECTED_QA_BROWSER_FAILURE');
}finally{
 for(const p of people)await p.ctx.close().catch(()=>{});
 await browser?.close().catch(()=>{});
 if(fixture){
  const cleanup=await cleanupFixture(admin,fixture);
  result.teardown=cleanup.ok?'PASS':'FAIL';
  if(!cleanup.ok)record('teardown','FAIL','QA_FIXTURE_CLEANUP_INCOMPLETE');
 }else result.teardown='NO_FIXTURE_CREATED';
}
result.finishedAt=new Date().toISOString();
result.overall=result.checks.every(x=>x.status==='PASS')&&result.teardown==='PASS'?'PASS':
 result.checks.some(x=>x.status==='FAIL')||result.teardown==='FAIL'?'FAIL':'BLOCKED';
// This is NOT a certification. This is a browser test of a prior deployed SHA.
result.certified=false;
const folder=resolve(repo,'reports/qa-master');mkdirSync(folder,{recursive:true});
writeFileSync(resolve(folder,'browser-evidence.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
console.log('NARA_QA_BROWSER_E2E '+result.overall+' · target='+targetSha.slice(0,12)+
 ' · checks='+result.checks.map(x=>x.id+':'+x.status).join(',')+
 ' · cleanup='+result.teardown);
process.exitCode=result.overall==='PASS'?0:2;
