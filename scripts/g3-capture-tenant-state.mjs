import assert from 'node:assert/strict';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {mkdir,access,writeFile,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../sandbox-runtime/node_modules/playwright/index.mjs';

// Manual QA login only. Do NOT submit passwords/tokens to this script or to chat.
const role=process.argv[2]?.toLowerCase();
const roles=['a-owner','a-learner'];
assert.ok(roles.includes(role),'Usage: node scripts/g3-capture-tenant-state.mjs a-owner|a-learner');
const origin='https://codezero-po1vvatip-codezerov1.vercel.app';
const token=process.env.VERCEL_OIDC_TOKEN;
assert.ok(token?.trim(),'BLOCKED: short-lived VERCEL_OIDC_TOKEN is missing. Do not paste it into chat.');
assert.ok(process.platform==='win32','BLOCKED: interactive session capture is designed for local Windows Chrome, not remote CI');
const appData=process.env.LOCALAPPDATA;
assert.ok(appData && isAbsolute(appData),'BLOCKED: a Windows LOCALAPPDATA directory is required');
const directory=resolve(appData,'Garciloga-QA-Sessions','codezero-po1vvatip-codezerov1.vercel.app');
const repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
const outside=relative(repo,directory);
assert.ok(outside && (outside.startsWith('..')||isAbsolute(outside)),
  'BLOCKED: session files must be stored outside the Git repository');
await mkdir(directory,{recursive:true,mode:0o700});
const physicalDirectory=await realpath(directory);
const outsidePhysical=relative(repo,physicalDirectory);
assert.ok(outsidePhysical && (outsidePhysical.startsWith('..')||isAbsolute(outsidePhysical)),
  'BLOCKED: session directory resolves into the Git repository');
const file=join(directory,role+'.json');
try {await access(file,constants.F_OK);throw Error('BLOCKED: '+role+' session already exists; remove/rename it locally only if replacing the session');}
catch(err) {if(err.code!=='ENOENT')throw err;}

const rl=createInterface({input:stdin,output:stdout});
let browser;
try {
  browser=await chromium.launch({headless:false});
  const context=await browser.newContext({viewport:{width:1280,height:850}});
  // Send temporary Vercel protection header ONLY to this preview origin.
  // All normal requests to Supabase QA are left untouched; the token is never attached to them.
  await context.route('**/*',route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==origin)return route.continue();
    const headers={...request.headers(),'x-vercel-trusted-oidc-idp-token':token};
    return route.continue({headers});
  });
  const page=await context.newPage();
  try {await page.goto(origin+'/login',{waitUntil:'domcontentloaded',timeout:30000});}
  catch(err) {throw Error('BLOCKED: unable to open preview /login; refresh OIDC token if redirected to SSO. '+err.message.split('\n')[0]);}
  assert.equal(new URL(page.url()).origin,origin,'BLOCKED: preview redirected to external SSO; refresh local OIDC token');
  console.log('\nG3 QA TENANT ROLE: '+role.toUpperCase());
  console.log(role==='a-owner'?'Use the existing QA03 Empresa A owner account.':'Use the existing QA04 Empresa A learner account.');
  console.log('1. In the opened Chromium, log in with the QA account for this role. Do not create a user.');
  console.log('2. Confirm the application reaches /dashboard and it is the correct QA account.');
  console.log('3. Return to this PowerShell terminal and press ENTER. No password is requested here.');
  await rl.question('Press ENTER after you have finished the QA login: ');
  let response;
  try {response=await page.goto(origin+'/dashboard',{waitUntil:'domcontentloaded',timeout:30000});}
  catch(err) {throw Error('BLOCKED: the QA dashboard was not accessible. '+err.message.split('\n')[0]);}
  await page.waitForTimeout(800);
  const final=new URL(page.url());
  assert.ok(final.origin===origin&&!final.pathname.startsWith('/login')&&
    response && response.status()<400,
    'BLOCKED: no confirmed QA application session; session NOT saved. Check login and preview environment.');
  const loginFormCount=await page.locator('form input[type="password"]').count();
  assert.equal(loginFormCount,0,'BLOCKED: login form is still visible; session NOT saved');
  // Verify the live tenant through the application before saving the private session.
  const teams=await page.goto(origin+'/teams',{waitUntil:'domcontentloaded',timeout:30000});
  assert.ok(teams && teams.status()===200 && new URL(page.url()).pathname==='/teams',
    'BLOCKED: /teams not accessible with this authenticated QA account');
  const companyA='3b9a5c63-f3dc-405a-92f4-5189a175f598';
  const companyB='6b849e17-984f-4bd9-941c-ebf72e8aa858';
  assert.equal(await page.locator('a[href="/teams/'+companyA+'"]').count(),1,
    'BLOCKED: this session does not belong to QA Empresa A');
  assert.equal(await page.locator('a[href="/teams/'+companyB+'"]').count(),0,
    'BLOCKED: this session also sees QA Empresa B; do not save a mixed tenant session');
  // The auth state is sensitive and stays only in LOCALAPPDATA, outside Git/OneDrive.
  const state=await context.storageState();
  const appHost=new URL(origin).hostname;
  // Save only the app origin, never cookies for Vercel SSO, identity providers or other sites.
  const appState={
    cookies:state.cookies.filter(c=>c.domain.replace(/^\./,'')===appHost),
    origins:state.origins.filter(o=>o.origin===origin),
  };
  assert.ok(appState.cookies.length>0 || appState.origins.some(o=>o.localStorage.length>0),
    'BLOCKED: no browser QA application session cookies or storage found; nothing saved');
  await writeFile(file,JSON.stringify(appState,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log('SAVED '+role.toUpperCase()+' storageState: '+file);
  console.log('Do NOT upload or paste this JSON, cookies or credentials.');
  await context.close();
} finally {
  rl.close();
  if(browser)await browser.close();
}
