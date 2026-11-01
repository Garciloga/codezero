/**
 * Autonomy demonstration (criterion 11), reproducible and isolated:
 * a throwaway git repo receives a new QA-only feature; Nara detects it,
 * selects its tests, runs them, catches a deliberate fault, classifies it,
 * proposes a fix, re-runs after the fix on an isolated branch, records the
 * REGRESSION → PASS history, removes all temporary data and repeats the
 * cycle with a second feature. No network, no secrets, no production.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildImpactPlan,classifyFile} from '../lib/qa-master/impact.mjs';
import {QA_MODULES} from '../lib/qa-master/catalog.mjs';

const runner=fileURLToPath(new URL('../scripts/qa-master-impact.mjs',import.meta.url));
const sh=(cwd,...a)=>{const r=spawnSync('git',a,{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
const nara=(cwd,base,...options)=>{
 const r=spawnSync(process.execPath,[runner,'--root='+cwd,'--catalog='+join(cwd,'catalog.json'),'--base='+base,'--run',...options],{cwd,encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME}});
 return {code:r.status,out:r.stdout+r.stderr,report:JSON.parse(readFileSync(join(cwd,'reports/qa-master/impact-evidence.json'),'utf8'))};
};
const feature=(dir,name,body)=>{
 mkdirSync(join(dir,'lib/qa-demo'),{recursive:true});
 writeFileSync(join(dir,`lib/qa-demo/${name}.mjs`),body);
 writeFileSync(join(dir,`tests/${name}.test.mjs`),`import test from 'node:test';import assert from 'node:assert/strict';
import {total} from '../lib/qa-demo/${name}.mjs';
test('${name} adds invoice amounts',()=>{assert.equal(total([10,5.5]),15.5);assert.equal(total([]),0);});\n`);
};

test('classifier and plan flag uncovered APIs, pages and migrations',()=>{
 assert.equal(classifyFile('app/api/x/route.ts'),'api');
 assert.equal(classifyFile('supabase/migrations/1_x.sql'),'migration');
 const root=fileURLToPath(new URL('../',import.meta.url));
 const plan=buildImpactPlan({root,modules:QA_MODULES,changedFiles:['app/api/brand-new-qa-probe/route.ts','app/help/tickets/page.tsx']});
 assert.ok(plan.coverageGaps.some(g=>g.file.includes('brand-new-qa-probe')&&g.status==='NOT_COVERED'));
 assert.ok(plan.affectedModules.some(m=>m.id==='soporte'));
 assert.ok(plan.selectedTests.some(t=>t.why.includes('module:soporte')));
});

test('end-to-end autonomous cycle: detect → run → fail → diagnose → fix → re-run → clean → repeat',()=>{
 const dir=mkdtempSync(join(tmpdir(),'nara-autonomy-'));
 try{
  sh(dir,'init','-q','-b','main');sh(dir,'config','user.email','qa@example.invalid');sh(dir,'config','user.name','Nara QA');
  mkdirSync(join(dir,'tests'));writeFileSync(join(dir,'catalog.json'),JSON.stringify([{id:'qa-demo',title:'QA demo',unit:[],journeys:[]}]));
  writeFileSync(join(dir,'README.md'),'demo\n');sh(dir,'add','.');sh(dir,'commit','-qm','base');
  // 1-4: new feature on a branch is detected and its test executed with no extra instruction.
  sh(dir,'checkout','-qb','feat/qa-demo-total');
  feature(dir,'qa-demo-total','export const total=xs=>xs.reduce((a,b)=>a+b,0);\n');
  sh(dir,'add','.');sh(dir,'commit','-qm','feat: demo total');
  let r=nara(dir,'main');
  assert.equal(r.code,0,r.out);
  assert.deepEqual(r.report.selectedTests.map(t=>t.test),['tests/qa-demo-total.test.mjs']);
  assert.equal(r.report.totals.PASS,1);
  // 5-7: deliberate controlled fault is detected, classified and given a proposal.
  writeFileSync(join(dir,'lib/qa-demo/qa-demo-total.mjs'),'export const total=xs=>xs.slice(1).reduce((a,b)=>a+b,0);\n');
  sh(dir,'commit','-qam','bug: controlled fault');
  r=nara(dir,'main');
  assert.equal(r.code,1);
  const res=r.report.results[0];
  assert.equal(res.state,'REGRESSION','previously green test now red');
  assert.equal(res.diagnosis.category,'FUNCTIONAL');assert.equal(res.diagnosis.defectOf,'application');
  assert.ok(res.diagnosis.proposal.length>10);assert.equal(res.diagnosis.autoFixAllowed,true);
  // 8-10: fix on an isolated branch, automatic re-run, history preserved.
  sh(dir,'checkout','-qb','fix/qa-demo-total');
  writeFileSync(join(dir,'lib/qa-demo/qa-demo-total.mjs'),'export const total=xs=>xs.reduce((a,b)=>a+b,0);\n');
  sh(dir,'commit','-qam','fix: restore total');
  r=nara(dir,'main');
  assert.equal(r.code,0);assert.equal(r.report.results[0].state,'PASS');
  const ledger=readFileSync(join(dir,'reports/qa-master/ledger.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(ledger.map(l=>l.result),['PASS','FAIL','PASS']);
  assert.ok(ledger.every(l=>/^[0-9a-f]{40}$/.test(l.sha)&&l.branch&&l.startedAt&&Number.isFinite(l.durationMs)));
  assert.ok(ledger[1].cause.startsWith('FUNCTIONAL'));
  // 12: repeat the cycle with another feature without reconfiguring the lab.
  feature(dir,'qa-demo-sum2','export const total=xs=>xs.reduce((a,b)=>a+b,0);\n');
  sh(dir,'add','.');sh(dir,'commit','-qm','feat: second');
  r=nara(dir,'main');
  assert.equal(r.code,0);
  assert.deepEqual(r.report.selectedTests.map(t=>t.test).sort(),['tests/qa-demo-sum2.test.mjs','tests/qa-demo-total.test.mjs']);
  // A capped run must account for every selected test and exit BLOCKED.
  r=nara(dir,'main','--max-tests=1');
  assert.equal(r.code,2,r.out);
  assert.equal(r.report.totals.PASS,1);
  assert.equal(r.report.totals.BLOCKED,1);
  assert.equal(r.report.results.length,r.report.selectedTests.length);
  assert.equal(r.report.results.find(x=>x.state==='BLOCKED').result,'BLOCKED');
 }finally{
  // 11: all temporary data removed and verified.
  rmSync(dir,{recursive:true,force:true});
  assert.equal(existsSync(dir),false);
 }
});
