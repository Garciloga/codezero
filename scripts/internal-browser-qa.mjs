import assert from 'node:assert/strict';
import {access, readFile, stat} from 'node:fs/promises';
import {isAbsolute, resolve, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../sandbox-runtime/node_modules/playwright/index.mjs';

// Read-only browser verification of real QA sessions. Never generates or saves credentials.
// Requires 4 locally stored Playwright storageState files; NEVER commit these to GitHub.
const raw = process.env.GARCILOGA_INTERNAL_QA_URL;
assert.ok(raw,'BLOCKED: GARCILOGA_INTERNAL_QA_URL is required');
const target = new URL(raw);
const local = ['localhost','127.0.0.1','[::1]'].includes(target.hostname);
const remote = target.protocol==='https:' && target.hostname.endsWith('.vercel.app') &&
  process.env.GARCILOGA_INTERNAL_QA_HOST === target.hostname;
assert.ok((local || remote) && !target.username && !target.password &&
  target.pathname==='/' && !target.search && !target.hash,
  'BLOCKED: refusing unapproved browser target; provide exact GARCILOGA_INTERNAL_QA_HOST');
const origin=target.origin;
const repositoryRoot=resolve(fileURLToPath(new URL('../',import.meta.url)));
const files={
  owner:process.env.GARCILOGA_INTERNAL_OWNER_STATE,
  finance:process.env.GARCILOGA_INTERNAL_FINANCE_STATE,
  staff:process.env.GARCILOGA_INTERNAL_STAFF_STATE,
  outsider:process.env.GARCILOGA_INTERNAL_OUTSIDER_STATE,
};
for(const [role,path] of Object.entries(files)) {
  assert.ok(path,`BLOCKED: missing ${role} storageState path; do not send credentials in chat`);
  assert.ok(isAbsolute(path),`BLOCKED: use an absolute path for the ${role} session outside Git repository`);
  const inside=relative(repositoryRoot,resolve(path));
  assert.ok(inside.startsWith('..') || isAbsolute(inside),`BLOCKED: ${role} session must NOT live inside the repository`);
  await access(path);
  assert.ok((await stat(path)).size>20,`BLOCKED: empty ${role} session file`);
}
const issues=[];
const report=(label,passed,details='')=>{
  console.log((passed?'PASS ':'FAIL ')+label);
  if(!passed)issues.push(label+(details?': '+details:''));
};
const token=process.env.VERCEL_OIDC_TOKEN;
assert.ok(!remote || (typeof token==='string' && token.trim()),
  'BLOCKED: short-lived VERCEL_OIDC_TOKEN is required for protected QA preview; keep it private');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const states={};
try {
  for(const role of Object.keys(files)) {
    const context=await browser.newContext({
      storageState:files[role],viewport:{width:390,height:844},
      reducedMotion:'reduce',
    });
    const page=await context.newPage();
    const runtimeErrors=[];
    const ssoRedirects=[];
    page.on('pageerror',err=>runtimeErrors.push(err.message));
    page.on('response',response=>{
      if(response.url().startsWith(origin+'/') && [301,302,303,307,308].includes(response.status()))
        ssoRedirects.push(response.status());
    });
    // Refuse ALL writes and cross-origin navigation/requests, including accidental form submits.
    await context.route('**/*',route=>{
      const req=route.request();
      const dest=new URL(req.url());
      if(dest.origin!==origin || !['GET','HEAD'].includes(req.method()))return route.abort();
      const headers={...req.headers()};
      if(token)headers['x-vercel-trusted-oidc-idp-token']=token;
      return route.continue({headers});
    });
    const visit=async pathname=>{
      let response;
      try {
        response=await page.goto(origin+pathname,{waitUntil:'domcontentloaded',timeout:25000});
      } catch(err) {
        if(ssoRedirects.length)throw new Error('BLOCKED: preview redirected to Vercel SSO; refresh the local short-lived OIDC token');
        throw err;
      }
      if(response && [401,403].includes(response.status()))
        throw new Error('BLOCKED: preview denied access at Vercel or application gate (HTTP '+response.status()+')');
      await page.locator('body').waitFor({state:'visible',timeout:10000});
      return {response,url:new URL(page.url()),forms:await page.locator('form[action="/api/internal/staff"]').count()};
    };
    states[role]={context,page,visit,runtimeErrors};
  }
  const owner=await states.owner.visit('/internal/team');
  report('owner can open protected staff administration',
    owner.url.origin===origin && owner.url.pathname==='/internal/team' && owner.forms>0,
    'verify owner session, staff tables and feature flag on QA');
  if(owner.forms>0){
    const names=await states.owner.page.locator('form[action="/api/internal/staff"] input[name="action"]').evaluateAll(nodes=>nodes.map(n=>n.value));
    report('owner UI includes controlled invite form',names.includes('invite'));
  }
  for(const role of ['finance','staff','outsider']) {
    const result=await states[role].visit('/internal/team');
    report(role+' cannot use owner-only staff forms',
      result.forms===0 && (result.url.pathname!=='/internal/team' || [401,403,404].includes(result.response?.status()??0)),
      'non-owner must be redirected away from /internal/team');
  }
  const finance=await states.finance.visit('/internal');
  report('finance permission presents finance destination',
    finance.url.pathname==='/internal' &&
    await states.finance.page.locator('a[href="/internal/finance"]').count()>0);
  const staff=await states.staff.visit('/internal');
  report('staff without owner role cannot see owner team destination',
    staff.url.pathname==='/internal' &&
    await states.staff.page.locator('a[href="/internal/team"]').count()===0);
  const outsider=await states.outsider.visit('/internal');
  report('non-internal user cannot access platform center',
    (outsider.url.pathname!=='/internal' || [401,403,404].includes(outsider.response?.status()??0)) && outsider.url.origin===origin);

  if(owner.forms>0) {
    for(const width of [320,360,390,412]) {
      await states.owner.page.setViewportSize({width,height:844});
      const measure=await states.owner.page.evaluate(()=>({
        viewport:document.documentElement.clientWidth,
        scroll:document.documentElement.scrollWidth,
      }));
      report('owner mobile no horizontal document overflow '+width+'px',measure.scroll<=measure.viewport+1,
        JSON.stringify(measure));
    }
    // Keyboard support is native for all management controls and details/summary.
    const unlabeled=await states.owner.page.locator('form[action="/api/internal/staff"] input:not([type="hidden"]),form[action="/api/internal/staff"] select').evaluateAll(elements=>
      elements.filter(el=>!el.labels?.length && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')).length);
    report('staff forms have accessible field labels',unlabeled===0,
      unlabeled+' controls missing accessible labels');
    try {
      const axeSource=await readFile(new URL('../sandbox-runtime/node_modules/axe-core/axe.min.js',import.meta.url),'utf8');
      await states.owner.page.evaluate(axeSource);
      const axe=await states.owner.page.evaluate(async()=>window.axe.run(document,{
        runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}
      }));
      report('owner staff page WCAG 2/2.1 A/AA axe violations = 0',axe.violations.length===0,
        axe.violations.map(v=>v.id+':'+v.nodes.length).join(','));
    } catch(err) {
      report('axe browser accessibility execution',false,String(err?.message??err));
    }
  }
  for(const [role,state] of Object.entries(states))
    report(role+' session no unhandled page exceptions',state.runtimeErrors.length===0,
      state.runtimeErrors.length+' runtime exceptions');
} finally {
  await Promise.all(Object.values(states).map(s=>s.context.close()));
  await browser.close();
}
console.log('GARCILOGA_INTERNAL_QA results '+(issues.length?'FAILED '+issues.length:'PASSED all checks'));
if(issues.length) {
  for(const item of issues)console.error('FAIL '+item);
  process.exitCode=1;
}
