#!/usr/bin/env node
/**
 * Capture authenticated Playwright sessions from temporary QA accounts.
 * Reads QA credentials from a 0600 manifest outside the checkout. The only
 * write issued to the app is POST /api/auth/login; no Stripe or email calls.
 */
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,statSync,chmodSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {validateManifest,QA_REF} from '../lib/qa-master/provision.mjs';
import {validatedQAPreview,verifyPrivateFileTarget,verifyServerAttestation} from '../lib/qa-master/target.mjs';
if(process.argv.length!==3||process.argv[2]!=='--capture'){
 console.error('Use --capture with QA-only protected preview and private fixture manifest.');
 process.exit(2);
}
const env=process.env,root=fileURLToPath(new URL('../',import.meta.url));
const git=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',timeout:5000});
const sha=git.status===0?git.stdout.trim():null;
const status=spawnSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8',timeout:5000});
const target=validatedQAPreview(env,{sha,clean:status.status===0&&!status.stdout.trim()});
const serverAttested=target&&await verifyServerAttestation(target,sha,{oidcToken:env.VERCEL_OIDC_TOKEN??null});
const dir=env.GARCILOGA_QA_PRIVATE_DIR,runId=env.GARCILOGA_QA_RUN_ID;
const file=dir&&runId?join(dir,'nara-qa-'+runId+'.json'):null;
if(!target||!serverAttested||!dir||!verifyPrivateFileTarget(dir,root)||!verifyPrivateFileTarget(file,root)||
   !/^\d{8}-[0-9a-f]{10}$/.test(runId??'')){
 console.error('BLOCKED QA_PREVIEW_OR_PRIVATE_FIXTURES_UNVERIFIED');process.exit(2);
}
let manifest;
try{
 const st=lstatSync(file);
 if(!st.isFile()||st.isSymbolicLink()||(process.platform!=='win32'&&(st.mode&0o077)!==0))
  throw Error('PRIVATE_CREDENTIAL_FILE_UNSAFE');
 manifest=JSON.parse(readFileSync(file,'utf8'));
 validateManifest(manifest);
 if(manifest.runId!==runId||manifest.projectRef!==QA_REF)throw Error('RUN_ID_MISMATCH');
}catch{
 console.error('BLOCKED QA_PRIVATE_MANIFEST_UNAVAILABLE');process.exit(2);
}
let browser;
const results=[];
try{
 browser=await chromium.launch({headless:true});
 for(const p of manifest.roles){
  let ctx;
  try{
   ctx=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:false});
   await ctx.route('**/*',route=>{
    const req=route.request();let u;
    try{u=new URL(req.url());}catch{return route.abort();}
    if(u.origin!==target.origin)return route.abort();
    if(!['GET','HEAD'].includes(req.method())&&
       !(req.method()==='POST'&&u.pathname==='/api/auth/login'))return route.abort();
    const headers={...req.headers()};
    // Never expose deployment access tokens to third parties.
    if(env.VERCEL_OIDC_TOKEN)headers['x-vercel-trusted-oidc-idp-token']=env.VERCEL_OIDC_TOKEN;
    return route.continue({headers});
   });
   const page=await ctx.newPage();
   const response=await page.goto(target.origin+'/login',{waitUntil:'domcontentloaded',timeout:20000});
   if(response?.status()!==200)throw Error('QA_LOGIN_PAGE_UNAVAILABLE');
   await page.locator('input[name="email"]').fill(p.email);
   await page.locator('input[name="password"]').fill(p.password);
   const auth=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login',{timeout:20000});
   await page.locator('form button[type="submit"]').click();
   if((await auth).status()!==200)throw Error('QA_AUTH_REJECTED');
   const profile=await page.goto(target.origin+'/profile',{waitUntil:'domcontentloaded',timeout:20000});
   if(profile?.status()!==200||new URL(page.url()).pathname!=='/profile')throw Error('QA_PROFILE_NOT_AUTHENTICATED');
   const email=(await page.locator('.profile-page p').filter({hasText:'Email:'})
    .locator('span[translate="no"]').first().textContent({timeout:10000}))?.trim().toLowerCase();
   if(email!==p.email)throw Error('QA_ROLE_IDENTITY_MISMATCH');
   const statePath=join(dir,'nara-qa-'+runId+'-'+p.role+'.json');
   if(!verifyPrivateFileTarget(statePath,root))throw Error('QA_STATE_PATH_UNSAFE');
   const state=await ctx.storageState();
   writeFileSync(statePath,JSON.stringify(state),{flag:'wx',mode:0o600});
   if(process.platform!=='win32')chmodSync(statePath,0o600);
   results.push({role:p.role,status:'PASS'});
  }catch{
   results.push({role:p.role,status:'BLOCKED'});
  }finally{await ctx?.close().catch(()=>{});}
 }
}catch{
 for(const p of manifest.roles)if(!results.some(r=>r.role===p.role))results.push({role:p.role,status:'BLOCKED'});
}finally{await browser?.close().catch(()=>{});}
console.log('NARA QA AUTH CAPTURE · '+results.map(r=>r.role+':'+r.status).join(' · '));
console.log('StorageState (if created) saved outside repository, never printed or uploaded.');
process.exitCode=results.some(r=>r.status!=='PASS')?2:0;
