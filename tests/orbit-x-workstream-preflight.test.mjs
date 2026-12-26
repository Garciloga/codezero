import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import {changedPaths,overlappingPaths,integrationWarnings,ORBIT_X_REFS,workstreamPreflight} from '../scripts/orbit-x-workstream-preflight.mjs';

test('reads new, modified, deleted and BOTH paths of renamed files',()=>{
 const lines='M\tapp/analytics/analytics-screen.tsx\nA\ttests/new.test.mjs\nD\tapp/old.tsx\nR096\tapp/components/old.tsx\tapp/components/new.tsx\nC100\tdocs/original.md\tdocs/copy.md\n';
 assert.deepEqual(changedPaths(lines),[
  'app/analytics/analytics-screen.tsx','app/components/new.tsx','app/components/old.tsx',
  'app/old.tsx','docs/copy.md','docs/original.md','tests/new.test.mjs'
 ]);
 assert.deepEqual(changedPaths(''),[]);
 assert.throws(()=>changedPaths('BAD\tfile'),/INVALID_GIT_DIFF/);
});
test('detects shared-file edits across independent branches without duplicating same-front paths',()=>{
 const overlaps=overlappingPaths({
  master:['lib/orbit-report.ts','docs/orbit-x/workstreams/00-master.md'],
  design:['app/layout.tsx','app/components/shared.css','app/components/shared.css'],
  prisma:['app/components/detroid/experience/decision-tree.tsx','app/components/shared.css'],
  mobile:['app/components/mobile-tabs.tsx','app/components/shared.css']
 });
 assert.deepEqual(overlaps,[{file:'app/components/shared.css',fronts:['design','mobile','prisma']}]);
 assert.deepEqual(overlappingPaths({master:['a'],design:['b'],prisma:[],mobile:[]}),[]);
});

test('non-overlapping CSS and mobile modules still produce explicit semantic review warnings',()=>{
 const warnings=integrationWarnings({
  master:['app/analytics/analytics-screen.tsx','lib/orbit-report.ts'],
  design:['app/layout.tsx','app/orbit-x-design-system.css'],
  prisma:['app/components/detroid/experience/decision-tree.tsx'],
  mobile:['app/mobile-viewport.css','app/components/orbit-navigation.tsx','app/components/vivo-shell.tsx']
 });
 assert.deepEqual(warnings.map(w=>w.code),[
  'CSS_CASCADE_REVIEW','ANALYTICS_NAVIGATION_SMOKE','PRISMA_MOBILE_INTERACTION'
 ]);
 assert.deepEqual(integrationWarnings({master:[],design:[],prisma:[],mobile:[]}),[]);
});

test('preflight uses fetched remote commits, detects conflicts, and never edits git refs',()=>{
 const dir=mkdtempSync(join(tmpdir(),'orbit-4front-'));
 const original=process.cwd();
 const git=(...args)=>{
  const r=spawnSync('git',args,{cwd:dir,encoding:'utf8'});
  assert.equal(r.status,0,'git '+args.join(' ')+' '+r.stderr);
  return r.stdout.trim();
 };
 try{
  git('init','-b','main');
  git('config','user.email','orbit-qa@example.invalid');
  git('config','user.name','Orbit QA');
  writeFileSync(join(dir,'root.txt'),'base');
  git('add','.');git('commit','-m','base');
  const base=git('rev-parse','HEAD');
  const refs={master:'orbit-master',design:'orbit-design',prisma:'orbit-prisma',mobile:'orbit-mobile'};
  for(const [front,name] of Object.entries(refs)){
   git('checkout','-b',name,base);
   writeFileSync(join(dir,front+'.txt'),front);
   git('add','.');git('commit','-m',front);
   git('update-ref','refs/remotes/origin/'+name,git('rev-parse','HEAD'));
   // A local branch deliberately points to the old base to test freshness.
   if(front==='design')git('reset','--hard',base);
  }
  git('checkout','main');
  process.chdir(dir);
  const before=git('show-ref');
  const first=workstreamPreflight(base,refs);
  assert.equal(first.status,'FILE_DISJOINT');
  assert.deepEqual(first.warnings,[],'non-overlapping temporary fixtures do not introduce cross-file semantics');
  assert.equal(first.changed.design,1,'must use fetched remote SHA, not stale local branch');
  assert.ok(first.resolvedHeads.design.source.startsWith('refs/remotes/origin/'));
  assert.notEqual(first.resolvedHeads.design.sha,base);
  assert.equal(git('show-ref'),before,'read-only: never move any refs');
  // Simulate another worker touching the same filename as an existing front.
  git('checkout','-b','orbit-conflict',base);
  writeFileSync(join(dir,'master.txt'),'overlap');
  git('add','.');git('commit','-m','overlap');
  git('update-ref','refs/remotes/origin/orbit-conflict',git('rev-parse','HEAD'));
  git('checkout','main');
  const collision=workstreamPreflight(base,{...refs,mobile:'orbit-conflict'});
  assert.equal(collision.status,'CONFLICT');
  assert.deepEqual(collision.conflicts,[{file:'master.txt',fronts:['master','mobile']}]);
  const missing=workstreamPreflight(base,{...refs,mobile:'unfetched-branch'});
  assert.equal(missing.status,'BLOCKED');
  assert.equal(missing.missing[0].front,'mobile');
  // Even when an unpublished branch is present locally, it cannot stand in
  // for evidence fetched from origin during a four-agent reconciliation.
  git('checkout','-b','local-only',base);
  writeFileSync(join(dir,'local-only.txt'),'unpublished');
  git('add','.');git('commit','-m','unpublished');
  git('checkout','main');
  const localOnly=workstreamPreflight(base,{...refs,mobile:'local-only'});
  assert.equal(localOnly.status,'BLOCKED');
  assert.equal(localOnly.missing[0].front,'mobile');
  // A discovered conflict never masks the missing fourth branch.
  const incompleteConflict=workstreamPreflight(base,{...refs,design:'orbit-conflict',mobile:'local-only'});
  assert.equal(incompleteConflict.status,'BLOCKED');
  assert.ok(incompleteConflict.conflicts.some(item=>item.file==='master.txt'));
 }finally{process.chdir(original);rmSync(dir,{recursive:true,force:true});}
});

test('a design branch that synced master commits is not falsely marked as a conflict',()=>{
 const dir=mkdtempSync(join(tmpdir(),'orbit-synced-design-')),initial=process.cwd();
 const git=(...args)=>{
  const r=spawnSync('git',args,{cwd:dir,encoding:'utf8'});
  assert.equal(r.status,0,'git '+args.join(' ')+' '+r.stderr);return r.stdout.trim();
 };
 try{
  git('init','-b','main');git('config','user.email','qa@example.invalid');
  git('config','user.name','Orbit QA');
  writeFileSync(join(dir,'root.txt'),'base');git('add','.');git('commit','-m','base');
  const base=git('rev-parse','HEAD');
  git('checkout','-b','orbit-master',base);
  writeFileSync(join(dir,'shared.ts'),'export const shared=1;\n');
  git('add','.');git('commit','-m','master shared');
  const syncSha=git('rev-parse','HEAD');
  git('checkout','-b','orbit-design',syncSha);
  writeFileSync(join(dir,'design.css'),':root{--brand:green}\n');
  git('add','.');git('commit','-m','design owns css');
  git('update-ref','refs/remotes/origin/orbit-design',git('rev-parse','HEAD'));
  git('checkout','orbit-master');
  writeFileSync(join(dir,'master-only.ts'),'export const master=2;\n');
  git('add','.');git('commit','-m','master continues');
  git('update-ref','refs/remotes/origin/orbit-master',git('rev-parse','HEAD'));
  for(const front of ['prisma','mobile']){
   git('checkout','-b','orbit-'+front,base);
   writeFileSync(join(dir,front+'.ts'),'export const '+front+'=1;\n');
   git('add','.');git('commit','-m',front);
   git('update-ref','refs/remotes/origin/orbit-'+front,git('rev-parse','HEAD'));
  }
  git('checkout','main');process.chdir(dir);
  const report=workstreamPreflight(base,{master:'orbit-master',design:'orbit-design',
   prisma:'orbit-prisma',mobile:'orbit-mobile'});
  assert.equal(report.status,'FILE_DISJOINT');
  assert.deepEqual(report.conflicts,[]);
  assert.equal(report.pairwiseBases['master:design'],syncSha);
  assert.equal(report.changed.design,2,'historic count includes shared master file');
  assert.equal(report.changed.master,2,'master has two unique file changes');
 }finally{process.chdir(initial);rmSync(dir,{recursive:true,force:true});}
});

test('preflight references remain isolated and refuse an unpinned base',()=>{
 assert.equal(Object.keys(ORBIT_X_REFS).length,4);
 assert.equal(ORBIT_X_REFS.master,'feat/orbit-x-integral-20261028');
 assert.equal(ORBIT_X_REFS.design,'feat/orbit-x-f1-design-system');
 assert.equal(ORBIT_X_REFS.prisma,'feat/orbit-x-f2-prisma-experience');
 assert.equal(ORBIT_X_REFS.mobile,'feat/orbit-x-f3-mobile-android');
 assert.throws(()=>workstreamPreflight('main'),/INVALID_BASE_SHA/);
 assert.throws(()=>workstreamPreflight('deadbeef'),/INVALID_BASE_SHA/);
});
