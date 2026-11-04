import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,readdirSync,existsSync,appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const QA_REF='lfbviwinvgcydgcpfezp';
export const excluded=p=>/nara[-_/]?qa|qa[-_/]?master|qa[-_/]?laboratory/i.test(p);
export function routePath(p){return '/'+p.replace(/^app\//,'').replace(/\/(page|route)\.[^.]+$/,'').replace(/^(page|route)\.[^.]+$/,'').split('/').filter(s=>s&&!/^\(.*\)$/.test(s)&&!s.startsWith('@')).join('/');}
export function verdict(rows){return rows.some(r=>['FAIL','REGRESSION'].includes(r.status))?'NOT READY FOR LAUNCH':rows.length&&rows.every(r=>r.status==='PASS')?'READY FOR LAUNCH':'INCOMPLETE EVIDENCE';}
const out='reports/platform';
const save=(name,data)=>{mkdirSync(out,{recursive:true});writeFileSync(out+'/'+name,typeof data==='string'?data:JSON.stringify(data,null,2)+'\n');};
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
export function scan(paths,content){
 const rows=[];
 for(const p of paths.filter(p=>!excluded(p))){
  if(/^app\/.*\/(page|route)\.(tsx?|jsx?)$/.test(p)||/^app\/(page|route)\.(tsx?|jsx?)$/.test(p)){
   const api=/\/route\./.test(p), methods=api?[...content(p).matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|export\s+(?:const|let)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map(m=>m[1]||m[2]):['UI'];
   for(const method of methods.length?[...new Set(methods)]:['UNKNOWN'])rows.push({id:method+' '+routePath(p),source:p,kind:api?'handler':'page',module:routePath(p).split('/').filter(Boolean)[api?1:0]||'portal',status:'NOT_COVERED',reason:'No complete UI/API/persistence/privacy/cleanup journey mapped. A route smoke test is insufficient.'});
  }
 }
 return rows;
}
function walk(dir){return existsSync(dir)?readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name]):[];}
async function main(){
 const mode=process.argv[2],sha=git('rev-parse','HEAD');
 if(process.env.PLATFORM_SHA&&process.env.PLATFORM_SHA!==sha)throw Error('Checkout SHA mismatch');
 if(mode==='inventory'){
  const paths=git('ls-files').split('\n'),rows=scan(paths,p=>readFileSync(p,'utf8'));
  const critical=['registration-individual','registration-enterprise','password-recovery','checkout-stripe-test-webhook-entitlement','subscription-renew-cancel-prorate-discount-seats','invoice-storage-expense-dashboard-privacy-cleanup','course-progress-decisions-certification-persistence','team-invite-roles-assignment-rls','support-create-reply-close-history-privacy-cleanup','languages-es-en-pt-fr-persistence','integrations-notifications-webhooks-permissions','nara-disabled-features-inaccessible','android-apk-emulator-login-logout','android-physical-push'];
  rows.push(...critical.map(id=>({id:'journey:'+id,module:id.split('-')[0],kind:'journey',status:id==='android-physical-push'?'BLOCKED':'NOT_COVERED',reason:id==='android-physical-push'?'Physical device and push service evidence unavailable.':'Complete real QA journey not implemented yet.'})));
  save('inventory.json',{sha,qa:QA_REF,generatedAt:new Date().toISOString(),excluded:'Nara QA laboratory only',rows,suites:paths.filter(p=>/\.(test|spec)\.(mjs|[jt]sx?)$/.test(p)&&!excluded(p)),workflows:paths.filter(p=>p.startsWith('.github/workflows/')&&!excluded(p)),integrations:paths.filter(p=>/stripe|supabase|resend|slack|whatsapp|push/i.test(p)&&!excluded(p))});
 }else if(mode==='preflight'){
  // Do not contact any application until Vercel independently proves its exact
  // commit, preview target, build-time and server-time database configuration.
  const result={sha,status:'BLOCKED',reason:'Preview isolation not independently verified'};
  try{
   const id=process.env.PLATFORM_PREVIEW_DEPLOYMENT_ID,token=process.env.VERCEL_TOKEN;
   if(!id||!token)throw Error('Missing qa Environment VERCEL_TOKEN or PLATFORM_PREVIEW_DEPLOYMENT_ID');
   if(!/^dpl_[a-zA-Z0-9]+$/.test(id))throw Error('Invalid immutable deployment ID');
   const url=new URL('https://api.vercel.com/v13/deployments/'+id);
   if(process.env.VERCEL_TEAM_ID)url.searchParams.set('teamId',process.env.VERCEL_TEAM_ID);
   const res=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});
   if(!res.ok)throw Error('Vercel deployment metadata unavailable ('+res.status+')');
   const d=await res.json();
   if(d.target==='production'||d.readyState!=='READY'||d.meta?.githubCommitSha!==sha)throw Error('Deployment must be READY Preview of exact evaluated SHA');
   const expected='https://'+QA_REF+'.supabase.co';
   if(d.env?.NEXT_PUBLIC_SUPABASE_URL!==expected||d.build?.env?.NEXT_PUBLIC_SUPABASE_URL!==expected)throw Error('Vercel metadata does not prove both runtime and build-time QA database; refusing application access');
   if(!d.url||!/^[-a-z0-9]+\.vercel\.app$/.test(d.url))throw Error('Invalid immutable Preview hostname');
   Object.assign(result,{status:'PASS',reason:'Vercel metadata verifies SHA and QA configuration',deployment:id,baseURL:'https://'+d.url});
   if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'verified=true\n');
  }catch(e){result.reason=e.message;console.log('BLOCKED: '+result.reason);}
  save('target.json',result);
 }else if(mode==='report'){
  const all=walk('reports/collected'),inv=all.find(p=>p.endsWith('/inventory.json'));
  const inventory=inv?read(inv):{sha,rows:[{id:'inventory',module:'infrastructure',status:'BLOCKED',reason:'Inventory artifact missing'}]};
  const rows=[...inventory.rows],targetPath=all.find(p=>p.endsWith('/target.json')),target=targetPath?read(targetPath):{status:'BLOCKED',reason:'Remote preflight artifact missing'};
  rows.push({id:'preview-isolation',module:'infrastructure',...target});
  const json=all.find(p=>p.endsWith('/real-e2e.json'));
  let browserTests=0;
  if(json){
   const report=read(json);
   function visit(s){for(const spec of s.specs||[])for(const t of spec.tests||[]){
    browserTests++;
    rows.push({id:t.projectName+': '+spec.title,module:'remote-browser',kind:'partial-journey',status:t.status==='expected'?'PASS':t.status==='skipped'?'BLOCKED':'FAIL',reason:'Scope limited to this assertion; no full module coverage inferred.'});
   }for(const child of s.suites||[])visit(child);}
   visit(report);
  }else rows.push({id:'remote-browser',module:'remote-browser',status:'BLOCKED',reason:'No browser result artifact'});
  const regression=all.filter(p=>p.endsWith('/certification.json')).flatMap(p=>read(p).results.filter(r=>r.status!=='skipped').map(r=>({...r,status:r.status==='passed'?'PASS':'FAIL',module:'isolated-regression',kind:'synthetic-or-local',artifact:p})));
  const needs=process.env.JOB_RESULTS?JSON.parse(process.env.JOB_RESULTS):{};
  for(const [job,value]of Object.entries(needs))if(value.result!=='success')rows.push({id:'job:'+job,module:'infrastructure',status:'BLOCKED',reason:'Job '+value.result});
  const counts=Object.fromEntries(['PASS','FAIL','BLOCKED','NOT_COVERED','REGRESSION'].map(s=>[s,rows.filter(r=>r.status===s).length]));
  // Discovery units are conservative: no automatic promotion by URL matching.
  const coverage={denominator:inventory.rows.length,numerator:0,percent:0,definition:'Fully certified discovered route/method and critical journey units. Partial browser and synthetic regressions receive no full-flow credit.'};
  const final={sha,run:process.env.GITHUB_SERVER_URL&&process.env.GITHUB_SERVER_URL+'/'+process.env.GITHUB_REPOSITORY+'/actions/runs/'+process.env.GITHUB_RUN_ID,qa:QA_REF,verdict:verdict(rows),counts,coverage,browserTests,rows,regression,target,modules:Object.fromEntries([...new Set(rows.map(r=>r.module))].map(m=>[m,verdict(rows.filter(r=>r.module===m))]))};
  save('master.json',final);
  const md=['# GARCILOGA — FULL PLATFORM E2E MASTER','',final.verdict,'','SHA: '+sha,'QA: '+QA_REF,'','Real browser tests: '+browserTests,'Full-flow coverage: 0% ('+coverage.denominator+' inventoried units; partial assertions excluded).','','## Status counts','',...Object.entries(counts).map(([k,v])=>'- '+k+': '+v),'','## Remote gate','',target.reason,'','## Launch risks','','Critical payment, invoice, training persistence, team RLS and support lifecycle journeys remain NOT_COVERED. No launch certification is issued.','','## All discovered units','','| Unit | Status |','| --- | --- |',...rows.map(r=>'| '+r.id.replaceAll('|','/')+' | '+r.status+' |'),'','## Isolated regression evidence','','These results are not real deployed E2E coverage.',...regression.map(r=>'- '+r.id+': '+r.status)].join('\n');
  save('master.md',md);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,md+'\n');
  console.log(final.verdict);
  if(final.verdict!=='READY FOR LAUNCH')process.exitCode=1;
 }else throw Error('Use inventory, preflight or report');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
