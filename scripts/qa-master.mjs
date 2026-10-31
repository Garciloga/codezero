#!/usr/bin/env node
/**
 * Nara QA Master — per-module orchestrator. Tests are evidence, not permissions.
 * Browser actions are GET/HEAD only. Never uses production, Stripe Live or real email.
 * Reports exclude cookies, credentials, page HTML, screenshots and sensitive URLs.
 */
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QA_MODULES,QA_PROJECT_REF,findModule,resolveJourneyPath,summarizeChecks} from '../lib/qa-master/catalog.mjs';
import {runRealAccessE2E} from '../lib/qa-master/access-journey.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2);
const selections=args.filter(a=>a.startsWith('--module=')).map(a=>a.slice(9));
const valid=args.every(a=>a==='--all'||a==='--list'||a.startsWith('--module='));
if(!valid||args.includes('--all')&&selections.length||selections.length>1||!args.length){
 console.error('Usage: npm run qa:master -- --list | --all | --module=<module-id>');
 process.exit(2);
}
if(args.includes('--list')){
 for(const m of QA_MODULES)console.log(m.id+' · '+m.title);
 process.exit(0);
}
const modules=args.includes('--all')?QA_MODULES:[findModule(selections[0])].filter(Boolean);
if(!modules.length){console.error('Unknown module. Use --list.');process.exit(2);}
const now=new Date().toISOString();
const git=(...params)=>{const r=spawnSync('git',params,{cwd:root,encoding:'utf8',timeout:5000});return r.status===0?r.stdout.trim():null;};
const sha=git('rev-parse','HEAD');
const dirty=(git('status','--porcelain','--untracked-files=normal')??'unknown')!=='';
const env=process.env;
const report={schemaVersion:1,system:'Nara QA Master',mode:'per-module',source:{sha:sha??'unavailable',clean:!dirty},
 startedAt:now,environment:'QA ONLY',accounts:'separate role identities (no privileged master impersonation)',results:[]};
const runUnit=m=>{
 const r=spawnSync(process.execPath,['--experimental-strip-types','--test',...m.unit],{
 cwd:root,timeout:180000,encoding:'utf8',maxBuffer:128000,
 env:{...Object.fromEntries(Object.entries(env).filter(([key])=>
  ['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','COMSPEC','CI'].includes(key.toUpperCase()))),
 NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:5495',
 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',
 SUPABASE_SECRET_KEY:'validation-placeholder',
 NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3295',
 CODEZERO_ENVIRONMENT:'sandbox'}
 });
 return {id:'unit-contracts',status:r.status===0?'PASS':r.error?.code==='ETIMEDOUT'?'BLOCKED':'FAIL',
  reason:r.status===0?'module unit/contract tests passed':r.error?.code??'MODULE_UNIT_TEST_FAILURE',count:m.unit.length};
};
function safeTarget(){
 const base=env.GARCILOGA_QA_BASE_URL,host=env.GARCILOGA_QA_APPROVED_HOST;
 if(!base||!host||!sha||dirty)return null;
 let u;try{u=new URL(base);}catch{return null;}
 const excluded=new Set(['codezero-nine.vercel.app','codezero-codezerov1.vercel.app','codezero-git-main-codezerov1.vercel.app']);
 if(u.origin!==base||u.protocol!=='https:'||u.hostname!==host||!host.endsWith('.vercel.app')||
    excluded.has(host)||host.includes('-git-main-')||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return null;
 if(env.GARCILOGA_QA_PROJECT_REF!==QA_PROJECT_REF||env.GARCILOGA_QA_DEPLOYMENT_SHA!==sha||
    !/^dpl_[A-Za-z0-9]+$/.test(env.GARCILOGA_QA_DEPLOYMENT_ID??'')||
    env.GARCILOGA_QA_ENV_CONFIRMED!=='1')return null;
 return u;
}
const target=safeTarget();
const sessionFor=role=>{
 const file=env['GARCILOGA_QA_STATE_'+role.toUpperCase()];
 if(!file||!isAbsolute(file))return null;
 const rel=relative(root,resolve(file));
 if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..')||!file.endsWith('.json'))return null;
 try{if(!statSync(file).isFile())return null;}catch{return null;}
 return file;
};
const installNetworkGuard=async(ctx,{allowLocalSignOut=false}={})=>{
 await ctx.route('**/*',route=>{
  const req=route.request();let u;
  try{u=new URL(req.url());}catch{return route.abort();}
  if(u.origin!==target.origin)return route.abort();
  // The only write authorized in real session E2E is local logout.
  if(!['GET','HEAD'].includes(req.method()) &&
   !(allowLocalSignOut&&req.method()==='POST'&&u.pathname==='/api/auth/signout'))
   return route.abort();
  return route.continue();
 });
};
const checkBrowser=async(module,checks)=>{
 const blocker=reason=>{
  for(let i=0;i<module.journeys.length;i++)checks.push({id:'browser-'+(i+1),status:'BLOCKED',reason});
  if(module.id==='acceso'){
   checks.push({id:'real-auth',status:'BLOCKED',reason});
   checks.push({id:'stateful-journey',status:'BLOCKED',reason});
  }
 };
 if(!target){blocker('QA_PREVIEW_PROVENANCE_REQUIRED');return;}
 if(module.requiresOrg&&!/^[0-9a-f-]{36}$/i.test(env.GARCILOGA_QA_ORG_A??'')){
  blocker('QA_ORGANIZATION_FIXTURE_REQUIRED');return;
 }
 if(module.journeys.some(j=>!sessionFor(j.role))){blocker('ROLE_SESSIONS_REQUIRED');return;}
 let chromium;
 try{({chromium}=await import('@playwright/test'));}catch{blocker('BROWSER_RUNTIME_UNAVAILABLE');return;}
 let browser;
 try{browser=await chromium.launch({headless:true});}
 catch{blocker('CHROMIUM_NOT_INSTALLED');return;}
 try{
  for(const [index,journey] of module.journeys.entries()){
   const id='browser-'+(index+1);
   let ctx;
   try{
    const path=resolveJourneyPath(journey,env.GARCILOGA_QA_ORG_A);
    ctx=await browser.newContext({storageState:sessionFor(journey.role),serviceWorkers:'block',ignoreHTTPSErrors:false});
    await installNetworkGuard(ctx);
    const page=await ctx.newPage();
    const res=await page.goto(target.origin+path,{waitUntil:'domcontentloaded',timeout:20000});
    const actualPath=new URL(page.url()).pathname;
    const status=res?.status()??0;
    const requestedPath=path.split(/[?#]/)[0];
    let passed=false;
    if(journey.expect==='deny'){
      passed=[401,403,404].includes(status)||actualPath!==requestedPath;
    }else{
      passed=status===200&&actualPath===requestedPath;
      if(passed&&journey.marker==='support-tickets')passed=await page.locator('#support-tickets').count()>0;
      if(passed&&journey.marker==='ticket')passed=await page.getByRole('heading',{name:/ticket|casos de soporte/i}).count()>0;
    }
    checks.push({id,status:passed?'PASS':'FAIL',reason:passed?'READ_ONLY_AUTHENTICATED_ROUTE':'UNEXPECTED_ROUTE_RESULT',
      role:journey.role,expected:journey.expect});
   }catch(e){
    checks.push({id,status:'BLOCKED',reason:/QA_ORG/.test(String(e))?'QA_ORGANIZATION_FIXTURE_REQUIRED':'BROWSER_NAVIGATION_ERROR',
      role:journey.role});
   }finally{await ctx?.close().catch(()=>{});}
  }
  if(module.id==='acceso'){
   const access=await runRealAccessE2E({
    browser,target,sessionFor,
    installNetworkGuard:ctx=>installNetworkGuard(ctx,{allowLocalSignOut:true})
   });
   checks.push(...access);
  }
 }finally{await browser.close();}
};
for(const m of modules){
 const checks=[runUnit(m)];
 await checkBrowser(m,checks);
 // Missing acceptance is recorded as BLOCKED, not silently green.
 const summary=summarizeChecks(checks,[...m.requiredAcceptance,...m.external.map(x=>'external:'+x)]);
 report.results.push({module:m.id,title:m.title,checks,acceptance:summary,externalPending:m.external});
 console.log(summary.status+' '+m.id+' · contracts='+checks[0].status+
  ' · browser='+checks.slice(1).filter(c=>c.status==='PASS').length+'/'+m.journeys.length+
  ' · pending='+summary.missingEvidence.join(','));
}
report.finishedAt=new Date().toISOString();
report.total={pass:report.results.filter(x=>x.acceptance.status==='PASS').length,
 fail:report.results.filter(x=>x.acceptance.status==='FAIL').length,
 blocked:report.results.filter(x=>x.acceptance.status==='BLOCKED').length};
report.certified=false; // Only the independent review/certification process can endorse a version.
report.deploymentAuthorized=false;
report.target=target?{host:target.hostname,sha,deploymentId:env.GARCILOGA_QA_DEPLOYMENT_ID,
 binding:'OPERATOR_ATTESTED_NOT_AUTOMATICALLY_VERIFIED'}:null;
const dir=resolve(root,'reports/qa-master');mkdirSync(dir,{recursive:true});
const output=resolve(dir,'modular-evidence.json');
writeFileSync(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log('Evidence: reports/qa-master/modular-evidence.json (no secrets or captured HTML)');
process.exitCode=report.total.fail?1:report.total.blocked?2:0;
