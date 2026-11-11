// Real QA only. No business writes, screenshots, traces or exported browser state.
import {chromium,devices} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin='https://qa.garciloga.com';
const roles=['owner','admin','employee','pocket','outsider'];
const output=process.env.GARCILOGA_QA_REPORT??'/tmp/p0-remote-qa-readonly.json';
const report={origin,expectedDeployment:process.env.GARCILOGA_QA_EXPECTED_DEPLOYMENT??null,checks:[],businessWrites:false};
async function run(){
 if(!process.env.GARCILOGA_QA_ACCOUNTS_JSON)throw Error('BLOCKED_QA_ACCOUNTS_NOT_CONFIGURED');
 const accounts=JSON.parse(process.env.GARCILOGA_QA_ACCOUNTS_JSON);
 for(const role of roles){const a=accounts[role];if(!a||typeof a.email!=='string'||!a.email.includes('@')||typeof a.password!=='string'||a.password.length<8)throw Error('BLOCKED_QA_ACCOUNT_FIELDS_INCOMPLETE');}
 if(!/^dpl_[a-zA-Z0-9]+$/.test(report.expectedDeployment??''))throw Error('BLOCKED_QA_DEPLOYMENT_NOT_CONFIGURED');
 const oidc=process.env.GARCILOGA_QA_OIDC_TOKEN;
 let access=null;
 if(process.env.GARCILOGA_QA_ACCESS_FILE){access=JSON.parse(await readFile(process.env.GARCILOGA_QA_ACCESS_FILE,'utf8')).url;const u=new URL(access);if(u.origin!==origin||!u.searchParams.has('_vercel_share'))throw Error('BLOCKED_QA_ACCESS_SCOPE');}
 if(!oidc&&!access)throw Error('BLOCKED_QA_PROTECTION_ACCESS_NOT_CONFIGURED');
 const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const mobile of [false,true])for(const colorScheme of ['light','dark'])for(const role of roles){
   const context=await browser.newContext({...mobile?devices['Pixel 7']:{viewport:{width:1440,height:900}},colorScheme,locale:'es-MX'});
   if(oidc)await context.route(origin+'/**',route=>route.continue({headers:{...route.request().headers(),'x-vercel-trusted-oidc-idp-token':oidc}}));
   const page=await context.newPage(),record={role,device:mobile?'Pixel 7 emulated':'desktop',colorScheme,status:'FAILED',step:'access'};
   try{
    if(access)await page.goto(access,{waitUntil:'domcontentloaded'});
    const response=await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);assert.equal(new URL(page.url()).origin,origin);
    const deploymentIds=[...new Set((await response.text()).match(/dpl_[a-zA-Z0-9]+/g)??[])];
    assert.deepEqual(deploymentIds,[report.expectedDeployment],'QA response must identify only the verified preview');
    await page.locator('input[name="password"]').waitFor();record.step='login';
    await page.locator('input[name="email"]').fill(accounts[role].email);await page.locator('input[name="password"]').fill(accounts[role].password);
    const login=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');await page.locator('form button[type="submit"]').click();assert.equal((await login).status(),200);
    record.step='home';await page.waitForURL(url=>url.origin===origin&&url.pathname!=='/login');
    await page.goto(origin+'/inicio',{waitUntil:'domcontentloaded'});
    if(role==='pocket')assert.equal(new URL(page.url()).pathname,'/mobile','company-required Pocket stays mandatory');
    else if(role==='owner'||role==='admin'||role==='employee')assert.equal(new URL(page.url()).pathname,'/inicio','authorized full view remains available');
    record.step='crm-role-boundary';const crm=await page.goto(origin+'/admin/crm?view=cuentas',{waitUntil:'domcontentloaded'});
    if(role==='owner'||role==='admin'){assert.equal(crm.status(),200);await page.getByRole('heading',{name:'Harkat',exact:true}).waitFor();}
    else assert.ok([403,404].includes(crm.status()));
    if(accounts[role].organizationId){
     record.step='time-off-own-scope';const org=accounts[role].organizationId;assert.match(org,/^[0-9a-f-]{36}$/i);
     const own=await page.evaluate(async(org)=>{const r=await fetch('/api/v1/leave/requests?organizationId='+encodeURIComponent(org),{cache:'no-store'});return {status:r.status,cache:r.headers.get('cache-control')};},org);
     assert.equal(own.status,role==='outsider'||accounts[role].timeOffView===false?403:200);if(own.status===200)assert.ok(own.cache?.includes('no-store'));
    }
    if(accounts[role].foreignOrganizationId&&['employee','pocket','outsider'].includes(role)){
     record.step='foreign-tenant';const org=accounts[role].foreignOrganizationId;assert.match(org,/^[0-9a-f-]{36}$/i);
     const status=await page.evaluate(async(org)=>(await fetch('/api/v1/leave/requests?organizationId='+encodeURIComponent(org),{cache:'no-store'})).status,org);assert.equal(status,403);
    }
    record.status='PASS';record.step='complete';
   }catch{/* Never log a Playwright error that could contain filled credentials. */}
   finally{
    try{if(new URL(page.url()).origin===origin)await page.evaluate(()=>fetch('/api/auth/signout',{method:'POST',redirect:'manual'}).then(()=>true));}catch{}
    await context.close();report.checks.push(record);console.log(JSON.stringify(record));
   }
  }
 }finally{await browser.close();}
 report.status=report.checks.every(c=>c.status==='PASS')?'PASS':'FAILED';
}
try{await run();}catch(error){report.status='BLOCKED';report.reason=String(error.message).startsWith('BLOCKED_')?error.message:'QA_CONFIGURATION_OR_RUNTIME_ERROR';}
await writeFile(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({status:report.status,reason:report.reason??null,checks:report.checks.length}));
if(report.status!=='PASS')process.exitCode=2;
