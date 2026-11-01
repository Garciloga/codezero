#!/usr/bin/env node
import {runStatefulJourneys} from '../lib/qa-master/stateful-journeys.mjs';
import {runProviderJourney} from '../lib/qa-master/provider-journey.mjs';
import {runRouteHealth} from '../lib/qa-master/route-health.mjs';
import {runQASupportTicketJourney} from '../lib/qa-master/support-journey.mjs';
import {runModuleRoutes} from '../lib/qa-master/module-routes.mjs';
/**
 * QA-only actual Playwright UI certification exercise.
 * Executed only on the QA master preview branch, using an ALREADY READY and
 * independently attested preview (the target SHA differs from this runner SHA).
 * Never contacts production or logs account credentials, cookies, HTML or PII.
 */
import {spawnSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import {chromium,request as apiRequest} from '@playwright/test';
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
const preflightDiagnostics=[];
function preflightBlocked(reason){
 const folder=resolve(repo,'reports/qa-master');mkdirSync(folder,{recursive:true});
 writeFileSync(resolve(folder,'browser-evidence.json'),JSON.stringify({
  schemaVersion:1,kind:'real-browser-auth',certified:false,overall:'BLOCKED',
  finishedAt:new Date().toISOString(),teardown:'NO_FIXTURE_CREATED',
  checks:[{id:'preflight',status:'BLOCKED',reason}],diagnostics:preflightDiagnostics
 },null,2)+'\n',{mode:0o600});
 console.error('NARA_QA_BROWSER_E2E BLOCKED · '+reason);process.exit(2);
}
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
 runnerSha!==targetSha&&target&&(
 typeof env.SUPABASE_SECRET_KEY==='string'&&env.SUPABASE_SECRET_KEY.length>20 ||
 typeof env.GARCILOGA_QA_FIXTURE_AGENT_KEY==='string'&&env.GARCILOGA_QA_FIXTURE_AGENT_KEY.length>=48);
if(!allowed){
 preflightBlocked('QA_BRANCH_OR_TARGET_INVALID');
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
  let shareToken=env.GARCILOGA_QA_BROWSER_SHARE_TOKEN.trim();
  if(shareToken.startsWith('https://')){
   const supplied=new URL(shareToken);
   if(supplied.origin!==target.origin)throw Error('SHARE_ORIGIN_MISMATCH');
   shareToken=supplied.searchParams.get('_vercel_share')??'';
  }
  if(!shareToken)throw Error('SHARE_VALUE_MISSING');
  browser=await installChromium();
  ctx=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:false});
  await ctx.route('**/*',route=>{
   try{if(new URL(route.request().url()).origin===target.origin&&
     ['GET','HEAD'].includes(route.request().method()))return route.continue();}
   catch{}
   if(!preflightDiagnostics.includes('SHARE_CROSS_ORIGIN_REQUEST_BLOCKED'))preflightDiagnostics.push('SHARE_CROSS_ORIGIN_REQUEST_BLOCKED');
   return route.abort();
  });
  const bootstrap=await ctx.newPage();
  const share=target.origin+'/?_vercel_share='+encodeURIComponent(shareToken);
  const opened=await bootstrap.goto(share,{waitUntil:'domcontentloaded',timeout:30000});
  preflightDiagnostics.push('SHARE_BOOTSTRAP_HTTP_'+(opened?.status()??0));
  // Present the share credential to the exact attestation request as well;
  // a public landing response alone may not establish a protection cookie.
  let response=await ctx.request.get(target.origin+'/api/qa-master/attestation?_vercel_share='+encodeURIComponent(shareToken),{maxRedirects:0,timeout:12000});
  for(let hop=0;hop<3&&response.status()>=300&&response.status()<400;hop++){
   const location=response.headers().location;
   if(!location)break;
   const next=new URL(location,target.origin);
   // Share exchange can remove its query via 307 after setting the cookie.
   // Never send this request to another origin or application endpoint.
   if(next.origin!==target.origin||next.pathname!=='/api/qa-master/attestation')break;
   response=await ctx.request.get(next.href,{maxRedirects:0,timeout:12000});
  }
  preflightDiagnostics.push('SHARE_ATTESTATION_HTTP_'+response.status());
  if(response.status()>=300&&response.status()<400){
   const redirect=new URL(response.headers().location??'/',target.origin);
   preflightDiagnostics.push('SHARE_ATTESTATION_REDIRECT_'+(redirect.origin===target.origin?
    (redirect.pathname==='/login'?'APP_LOGIN':'SAME_ORIGIN'):
    (redirect.hostname==='vercel.com'?'VERCEL_AUTH':'OTHER_ORIGIN')));
  }
  if(response.status()===200){
   const data=await response.json();
   if(data?.schemaVersion===1&&data?.environment==='qa'&&data?.projectRef===QA_REF&&data?.sha===targetSha){
    bootstrapCookies=await ctx.storageState();attested=true;
   }else preflightDiagnostics.push('SHARE_ATTESTATION_IDENTITY_MISMATCH');
  }
 }catch(e){
  const known=['SHARE_ORIGIN_MISMATCH','SHARE_VALUE_MISSING'];
  preflightDiagnostics.push(known.includes(e?.message)?e.message:'SHARE_BOOTSTRAP_REQUEST_FAILED');
 }
 finally{await ctx?.close().catch(()=>{});}
 console.log('NARA_QA_SHARE_ACCESS '+preflightDiagnostics.join(','));
}
if(!attested){
 await browser?.close().catch(()=>{});
 preflightBlocked('TARGET_QA_ATTESTATION_REJECTED');
}
const admin=env.SUPABASE_SECRET_KEY?createClient(QA_URL,env.SUPABASE_SECRET_KEY,{
 auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
}):null;
if(admin){
 const {error}=await admin.auth.admin.listUsers({page:1,perPage:1});
 if(error)preflightBlocked('QA_ADMIN_NOT_AUTHORIZED');
}
// The privileged QA credential never leaves the attested Preview server.
async function brokerRequest(action,additional={}){
 const key=env.GARCILOGA_QA_FIXTURE_AGENT_KEY;
 if(!key)throw Error('QA_BROKER_KEY_UNAVAILABLE');
 const ctx=await apiRequest.newContext({storageState:bootstrapCookies??undefined,ignoreHTTPSErrors:false});
 try{
  const headers={Authorization:'Bearer '+key,Accept:'application/json'};
  if(trustedOidc)headers['x-vercel-trusted-oidc-idp-token']=trustedOidc;
  const r=await ctx.post(target.origin+'/api/qa-master/fixtures',{
   data:{action,...additional},headers,timeout:30000,maxRedirects:0
  });
  if(r.status()!==200)throw Error('QA_BROKER_REQUEST_REJECTED');
  const result=await r.json();
  if(!result?.ok)throw Error('QA_BROKER_REQUEST_REJECTED');
  return result;
 }finally{await ctx.dispose();}
}
const result={schemaVersion:1,kind:'real-browser-auth',runnerSha,targetSha,
 targetDeploymentId:env.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,startedAt:new Date().toISOString(),
 certified:false,checks:[],teardown:'BLOCKED'};
const record=(id,status,reason)=>result.checks.push({id,status,reason});
let fixture=null,fixtureProof=null;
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
 let r=await person.page.goto(target.origin+path,{waitUntil:'domcontentloaded',timeout:30000});
 // A hash-only navigation has no response; verify the document with a fresh read.
 if(!r)r=await person.page.reload({waitUntil:'domcontentloaded',timeout:30000});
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
async function clearFixtureReadAudit(manifest,runId){
 if(!/^\d{8}-[0-9a-f]{10}$/.test(runId))throw Error('QA_AUDIT_SCOPE_INVALID');
 for(const org of manifest.organizations??[]){
  if(!['A','B'].some(code=>org.name==='Nara QA '+runId+' '+code))throw Error('QA_AUDIT_SCOPE_INVALID');
  const row=await admin.from('organizations').select('name').eq('id',org.id).maybeSingle();
  if(row.error||row.data&&row.data.name!==org.name)throw Error('QA_AUDIT_SCOPE_INVALID');
  if(row.data){const removed=await admin.from('client_core_audit').delete().eq('organization_id',org.id);if(removed.error)throw Error('QA_READ_AUDIT_CLEANUP_FAILED');}
 }
}
try{
 try{browser??=await installChromium();record('chromium','PASS','REAL_BROWSER_STARTED');}
 catch(e){
   const allowed=['CHROMIUM_INSTALLER_CLI_MISSING','CHROMIUM_INSTALL_TIMEOUT','CHROMIUM_INSTALL_FAILED','CHROMIUM_LAUNCH_AFTER_INSTALL_FAILED'];
   const reason=allowed.includes(e?.message)?e.message:'CHROMIUM_UNAVAILABLE';
   record('chromium','BLOCKED',reason);
   throw Error('CHROMIUM_UNAVAILABLE');
  }
 if(admin&&env.GARCILOGA_QA_RECOVER_RUN_ID){
  const oldRun=env.GARCILOGA_QA_RECOVER_RUN_ID;
  if(!/^\d{8}-[0-9a-f]{10}$/.test(oldRun))throw Error('QA_RECOVERY_RUN_INVALID');
  const listed=await admin.auth.admin.listUsers({page:1,perPage:1000});
  const orgs=await admin.from('organizations').select('id,name').like('name','Nara QA '+oldRun+' %');
  if(listed.error||orgs.error)throw Error('QA_RECOVERY_LOOKUP_FAILED');
  const users=listed.data.users.filter(u=>u.email?.startsWith('nara-qa-'+oldRun+'-')&&u.email.endsWith('@example.invalid'));
  if(users.length>4||orgs.data.length>2||users.some(u=>!['learner','manager','owner','outsider'].some(role=>u.email==='nara-qa-'+oldRun+'-'+role+'@example.invalid'))||orgs.data.some(o=>!['A','B'].some(code=>o.name==='Nara QA '+oldRun+' '+code)))throw Error('QA_RECOVERY_SCOPE_INVALID');
  await clearFixtureReadAudit({organizations:orgs.data},oldRun);
  const recovered=await cleanupFixture(admin,{roles:users.map(u=>({id:u.id})),organizations:orgs.data});
  if(!recovered.ok)throw Error('QA_RECOVERY_FAILED');
  record('previous-fixture-recovery','PASS','EXACT_FAILED_QA_RUN_REMOVED');
 }
 if(admin)fixture=await provisionFixture(admin,{runId:makeRunId()});
 else{const result=await brokerRequest('create');fixture=result.fixture;fixtureProof=result.proof;}
 record('qa-fixtures','PASS','FOUR_TEMP_USERS_TWO_TEMP_ORGS');
 try{
  // Sequential sessions avoid abandoning in-flight logins before fixture teardown
  // and yield one sanitized, actionable failure stage per role.
  for(const role of ['learner','manager','owner','outsider'])people.push(await loggedIn(role));
  record('login-ui','PASS','FOUR_REAL_BROWSER_AUTHENTICATED_IDENTITIES');
 }catch(e){
  const code=/^QA_LOGIN_(learner|manager|owner|outsider)_[A-Z_]+_(?:LOGIN_(?:(?:PAGE_HTTP_|HTTP_)[1-5][0-9]{2}|POST_(?:NOT_SENT|NETWORK_FAILED|NO_RESPONSE))|CLIENT_HYDRATION_TIMEOUT|PROFILE_REDIRECT|PRIVATE_CACHE_POLICY|PROFILE_NOT_CURRENT_USER|BROWSER_INTERACTION_FAILURE)$/.test(e?.message??'')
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
 result.modules=await runModuleRoutes({person,visit,orgA});
 for(const module of result.modules)record('module-routes:'+module.module,module.status,'READ_ONLY_ROUTE_MATRIX_NOT_STATEFUL_CERTIFICATION');
 const statefulHeaders=trustedOidc?{'x-vercel-trusted-oidc-idp-token':trustedOidc}:{};
 result.stateful=await runStatefulJourneys({admin,fixture,person,target,visit,headers:statefulHeaders});
 for(const journey of result.stateful)record('stateful:'+journey.module,journey.status,journey.reason??'APPLICATION_WRITE_AND_PERSISTENCE_CHECKED');
 if(env.GARCILOGA_QA_PROVIDER_E2E==='1'){
  result.providers=await runProviderJourney({browser,fixture,person,target,secret:env.SUPABASE_SECRET_KEY,headers:statefulHeaders});
  record('provider-integrations',result.providers.status,result.providers.reason??'TEST_CHECKOUT_RENEWAL_AND_EMAIL_RECEIPTS');
 }
 if(env.GARCILOGA_QA_ROUTE_HEALTH==='1'){
  result.routeHealth=await runRouteHealth({repo,target,person,orgA,headers:statefulHeaders});
  record('route-health',result.routeHealth.totals.FAIL?'FAIL':'PASS','HTTP_HEALTH_ONLY_DYNAMIC_FIXTURES_REMAIN_EXPLICIT');
 }
 if(admin){
  const clients={};
  try{
   for(const role of ['learner','outsider']){
    const account=fixture.roles.find(r=>r.role===role);
    const client=createClient(QA_URL,env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const signed=await client.auth.signInWithPassword({email:account.email,password:account.password});
    if(signed.error||signed.data.user?.id!==account.id)throw Error('SUPPORT_SESSION_UNAVAILABLE');
    clients[role]=client;
   }
   const support=await runQASupportTicketJourney({admin,learner:clients.learner,outsider:clients.outsider,actorId:fixture.roles.find(r=>r.role==='learner').id,runId:fixture.runId});
   result.stateful.push({module:'soporte',...support,kind:'backend-rpc-persistence-rls'});
   record('stateful:soporte',support.status,support.code);
  }catch{record('stateful:soporte','BLOCKED','SUPPORT_SESSION_UNAVAILABLE');}
  finally{for(const client of Object.values(clients))await client.auth.signOut({scope:'local'}).catch(()=>{});}
 }
 let logoutStage='OPEN_CONFIRMATION';
 try{
  const learner=person('learner'),owner=person('owner');
  await visit(learner,'/profile');
  // VivoShell renders hidden mobile and desktop sign-out forms before main.
  // Restrict the action to the visible profile form, not .first() globally.
  logoutStage='FIND_PROFILE_SIGNOUT';
  const form=learner.page.locator('main.profile-page form[action="/api/auth/signout"]');
  if(await form.count()!==1)throw Error('PROFILE_SIGNOUT_FORM_MISSING');
  await form.waitFor({state:'visible',timeout:15000});
  const openButton=form.getByRole('button',{name:'Cerrar sesión'});
  if(await openButton.count()!==1)throw Error('PROFILE_SIGNOUT_BUTTON_MISSING');
  await openButton.waitFor({state:'visible',timeout:15000});
  logoutStage='WAIT_SIGNOUT_HYDRATION';
  await learner.page.waitForFunction(()=>{
    const btn=document.querySelector('main.profile-page form[action="/api/auth/signout"] button[type="button"]');
    return Boolean(btn)&&Object.keys(btn).some(key=>
      key.startsWith('__reactProps')&&typeof btn[key]?.onClick==='function');
  },null,{timeout:15000});
  logoutStage='OPEN_CONFIRMATION';
  await openButton.click();
  logoutStage='CONFIRMATION_VISIBLE';
  await form.getByRole('button',{name:'Sí, salir'}).waitFor({state:'visible',timeout:15000});
  logoutStage='SUBMIT_CONFIRMATION';
  const [post]=await Promise.all([
    learner.page.waitForResponse(r=>{
      try{
        const u=new URL(r.url());
        return u.origin===target.origin&&u.pathname==='/api/auth/signout'&&
          r.request().method()==='POST';
      }catch{return false;}
    },{timeout:20000}),
    form.getByRole('button',{name:'Sí, salir'}).click()
  ]);
  logoutStage='CHECK_RESPONSE';
  if(post.status()!==303)throw Error('SIGNOUT_HTTP_'+post.status());
  const location=post.headers()['location'];
  if(!location||new URL(location,target.origin).origin!==target.origin)
    throw Error('SIGNOUT_FOREIGN_REDIRECT');
  logoutStage='CHECK_REVOKED_SESSION';
  const previous=await visit(learner,'/profile');
  logoutStage='CHECK_OTHER_SESSION';
  const separate=await visit(owner,'/admin');
  const pass=previous.path==='/login'&&separate.status===200&&separate.path==='/admin';
  record('logout-ui',pass?'PASS':'FAIL',
   pass?'LOCAL_LOGOUT_OTHER_SESSION_UNAFFECTED':
     previous.path!=='/login'?'SIGNED_OUT_SESSION_STILL_ACTIVE':'OTHER_SESSION_INVALIDATED');
 }catch(e){
  // Explicit allowlist: do not log raw exceptions, navigation URLs, tokens or
  // response bodies. Stage and HTTP status are sufficient for diagnosis.
  const known=['SIGNOUT_FOREIGN_REDIRECT','SIGNED_OUT_SESSION_STILL_ACTIVE',
    'OTHER_SESSION_INVALIDATED','PROFILE_SIGNOUT_FORM_MISSING','PROFILE_SIGNOUT_BUTTON_MISSING'];
  const reason=/^SIGNOUT_HTTP_[1-5][0-9]{2}$/.test(e?.message??'')?
    e.message:known.includes(e?.message)?e.message:
    logoutStage==='WAIT_SIGNOUT_HYDRATION'?'SIGNOUT_HYDRATION_TIMEOUT':
    logoutStage==='FIND_PROFILE_SIGNOUT'?'PROFILE_SIGNOUT_NOT_VISIBLE':
    logoutStage==='CONFIRMATION_VISIBLE'?'SIGNOUT_CONFIRMATION_NOT_VISIBLE':
    'LOGOUT_BROWSER_NAVIGATION_ERROR';
  console.warn('NARA_QA_LOGOUT_DIAGNOSTIC stage='+logoutStage+' code='+reason);
  record('logout-ui','FAIL',reason);
 }
 try{
  const response=await person('owner').ctx.request.get(target.origin+'/api/qa-master/attestation',{headers:statefulHeaders,maxRedirects:0,timeout:12000});
  const identity=response.status()===200?await response.json():null;
  record('target-stability',identity?.environment==='qa'&&identity?.projectRef===QA_REF&&identity?.sha===targetSha?'PASS':'FAIL','SERVER_COMMIT_VERIFIED_AFTER_ENTIRE_RUN');
 }catch{record('target-stability','FAIL','FINAL_SERVER_ATTESTATION_UNAVAILABLE');}
}catch(e){
 if(!result.checks.some(x=>x.status==='FAIL'||x.status==='BLOCKED'))
  record('runner','BLOCKED','UNEXPECTED_QA_BROWSER_FAILURE');
}finally{
 for(const p of people)await p.ctx.close().catch(()=>{});
 await browser?.close().catch(()=>{});
 if(fixture){
  let cleanup;
  if(admin){
   let readAuditClean=true;try{await clearFixtureReadAudit(fixture,fixture.runId);}catch{readAuditClean=false;}
   cleanup=await cleanupFixture(admin,fixture);if(!readAuditClean)cleanup.ok=false;
  }
  else{try{cleanup=await brokerRequest('cleanup',{fixture,proof:fixtureProof});}
       catch{cleanup={ok:false,failures:['QA_BROKER_TEARDOWN_FAILED']};}}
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
