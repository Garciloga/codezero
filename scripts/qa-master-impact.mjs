#!/usr/bin/env node
/**
 * Nara QA · autonomous impact runner.
 *   node scripts/qa-master-impact.mjs --base=<ref> [--head=HEAD] [--run] [--root=dir] [--catalog=file.json]
 * 1. git diff base...head  2. impact plan  3. (--run) execute every selected test in isolation
 * 4. diagnose failures  5. append sanitized records to the ledger  6. write JSON + Markdown report.
 * Exit: 0 all PASS, 1 any FAIL/REGRESSION, 2 BLOCKED only. Never contacts providers or production.
 */
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildImpactPlan} from '../lib/qa-master/impact.mjs';
import {diagnose} from '../lib/qa-master/diagnosis.mjs';
import {record,append,load,testState} from '../lib/qa-master/ledger.mjs';

const arg=(n,d=null)=>{const a=process.argv.find(x=>x.startsWith('--'+n+'='));return a?a.slice(n.length+3):process.argv.includes('--'+n)?true:d;};
const root=resolve(arg('root',fileURLToPath(new URL('../',import.meta.url))));
const head=arg('head','HEAD'),base=arg('base','origin/main');
const MAX_TESTS=Number(arg('max-tests',Infinity)),PER_TEST_MS=Number(arg('test-timeout-ms',120000));
if(!(MAX_TESTS===Infinity||Number.isSafeInteger(MAX_TESTS)&&MAX_TESTS>0)||!Number.isSafeInteger(PER_TEST_MS)||PER_TEST_MS<=0){
 console.error('BLOCKED ENVIRONMENT invalid test budget or timeout');process.exit(2);
}
const git=(...p)=>{const r=spawnSync('git',p,{cwd:root,encoding:'utf8',timeout:15000});if(r.status!==0)throw Error('GIT_FAILED: '+p.join(' ')+' '+(r.stderr||'').trim());return r.stdout.trim();};
const modules=arg('catalog')?JSON.parse(readFileSync(resolve(arg('catalog')),'utf8')):(await import('../lib/qa-master/catalog.mjs')).QA_MODULES;

let sha,branch,changed;
try{
 sha=git('rev-parse',head);
 branch=process.env.GITHUB_HEAD_REF||process.env.GITHUB_REF_NAME||git('rev-parse','--abbrev-ref','HEAD');
 const mb=git('merge-base',base,head);
 changed=git('diff','--name-only','--diff-filter=ACMR',mb,head).split('\n').filter(Boolean);
 // Uncommitted work is part of the change set when running locally.
 if(head==='HEAD')changed.push(...git('status','--porcelain','--untracked-files=all').split('\n').filter(Boolean).map(l=>l.slice(3).split(' -> ').at(-1)));
}catch(e){
 console.error('BLOCKED ENVIRONMENT '+e.message);process.exit(2);
}
const plan=buildImpactPlan({root,changedFiles:changed,modules});
const owner=t=>plan.affectedModules.find(m=>modules.find(x=>x.id===m.id)?.unit.includes(t))?.id??'unassigned';
const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,CI:process.env.CI??'',
 NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:5495',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',
 SUPABASE_SECRET_KEY:'validation-placeholder',NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3295',CODEZERO_ENVIRONMENT:'sandbox'};
const ledgerFile=resolve(root,arg('ledger','reports/qa-master/ledger.jsonl'));
const prior=load(ledgerFile);
const results=[];
if(arg('run')){
 const queue=plan.selectedTests.slice(0,MAX_TESTS);
 for(const {test} of queue){
  const startedAt=new Date().toISOString(),t0=Date.now();
  const r=spawnSync(process.execPath,['--experimental-strip-types','--test',test],{cwd:root,env,encoding:'utf8',timeout:PER_TEST_MS,maxBuffer:4e6});
  const out=(r.stdout||'')+'\n'+(r.stderr||'')+(r.error?'\n'+r.error.code:'');
  const result=r.status===0?'PASS':r.error?.code==='ETIMEDOUT'||r.error?'BLOCKED':'FAIL';
  const module=owner(test);
  const d=result==='PASS'?null:diagnose({test,output:out,module,sha});
  const hist=prior.filter(p=>p.test===test);
  const rec=record({module,feature:test,testType:'unit-integration',test,sha,branch,environment:process.env.CI?'github-actions':'local',
   startedAt,durationMs:Date.now()-t0,result,error:d?.excerpt,severity:d?(d.category==='RLS_SECURITY'?'critical':d.layer==='APP'?'high':'medium'):undefined,
   cause:d?d.category+' · '+d.defectOf+(d.probableLocation?' · '+d.probableLocation:''):undefined,proposal:d?.proposal});
  append(ledgerFile,rec);
  const state=testState([...hist,rec]);
  results.push({test,module,result,state,durationMs:rec.durationMs,diagnosis:d});
  console.log(state.padEnd(10)+' '+test+(d?' · '+d.category+' ('+d.defectOf+')':''));
 }
 for(const {test} of plan.selectedTests.slice(queue.length)){
  const module=owner(test);
  const rec=record({module,feature:test,testType:'unit-integration',test,sha,branch,
   environment:process.env.CI?'github-actions':'local',startedAt:new Date().toISOString(),durationMs:0,
   result:'BLOCKED',cause:'TEST_BUDGET_EXCEEDED',proposal:'Run without --max-tests to execute the complete selection.'});
  append(ledgerFile,rec);
  results.push({test,module,result:'BLOCKED',state:'BLOCKED',durationMs:0,diagnosis:null});
  console.log('BLOCKED    '+test+' · TEST_BUDGET_EXCEEDED');
 }
}
for(const g of plan.coverageGaps)append(ledgerFile,record({module:'unassigned',feature:g.file,testType:g.required.join('+')||'unit',test:'gap:'+g.file,sha,branch,
 environment:'static',startedAt:new Date().toISOString(),durationMs:0,result:'NOT_COVERED',cause:g.reason,proposal:g.suggestion}));
const count=s=>results.filter(r=>r.state===s).length;
const report={...plan,sha,branch,base,generatedAt:new Date().toISOString(),executed:!!arg('run'),
 totals:{PASS:count('PASS'),FAIL:count('FAIL'),REGRESSION:count('REGRESSION'),BLOCKED:count('BLOCKED'),NOT_COVERED:plan.coverageGaps.length},
 results,certified:false,note:'Impact evidence covers only the executed tests; it never certifies a module.'};
const dir=resolve(root,'reports/qa-master');mkdirSync(dir,{recursive:true});
writeFileSync(join(dir,'impact-evidence.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
const md=['## Nara QA · impacto de cambios','',`SHA \`${sha.slice(0,12)}\` · rama \`${branch}\` · base \`${base}\``,'',
 `Archivos: ${plan.changedFiles} · módulos afectados: ${plan.affectedModules.map(m=>m.id).join(', ')||'ninguno'} · pruebas seleccionadas: ${plan.selectedTests.length}`,'',
 '| Estado | Total |','|---|---|',...Object.entries(report.totals).map(([k,v])=>`| ${k} | ${v} |`),'',
 ...results.filter(r=>r.diagnosis).map(r=>`- **${r.state}** \`${r.test}\` → ${r.diagnosis.category} (${r.diagnosis.defectOf})${r.diagnosis.probableLocation?' en `'+r.diagnosis.probableLocation+'`':''}: ${r.diagnosis.proposal}`),
 ...plan.coverageGaps.map(g=>`- **NOT_COVERED** \`${g.file}\` (${g.kind}): ${g.reason} — requiere ${g.required.join(', ')}`),
 '','_Evidencia de impacto ≠ certificación. Sin secretos ni datos de clientes._'].join('\n');
writeFileSync(join(dir,'impact-summary.md'),md+'\n');
console.log(`NARA_QA_IMPACT files=${plan.changedFiles} modules=${plan.affectedModules.length} tests=${plan.selectedTests.length} `+
 Object.entries(report.totals).map(([k,v])=>k+'='+v).join(' '));
process.exitCode=report.totals.FAIL||report.totals.REGRESSION?1:report.totals.BLOCKED?2:0;
