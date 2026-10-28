import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('real Git isolation gate passes clean scope, blocks absent base and rejects migrations',()=>{
 const root=mkdtempSync(join(tmpdir(),'p0-isolation-'));
 const git=(...args)=>{
  const result=spawnSync('git',args,{cwd:root,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
 };
 const readiness=()=>{
  const result=spawnSync(process.execPath,['scripts/p0-readiness-check.mjs'],{cwd:root,encoding:'utf8'});
  const evidence=JSON.parse(result.stdout);
  assert.equal(evidence.summary.arrivalEligible,false);
  return evidence.results.find(r=>r.check==='Production payment and migration isolation');
 };
 try{
  mkdirSync(join(root,'scripts'));
  copyFileSync(new URL('../scripts/p0-readiness-check.mjs',import.meta.url),join(root,'scripts/p0-readiness-check.mjs'));
  git('init');
  git('add','.');
  git('-c','user.name=P0 fixture','-c','user.email=p0@example.invalid','commit','-m','fixture');
  const missing=readiness();
  assert.equal(missing.status,'BLOCKED');
  assert.equal(missing.reason,'BASE_COMPARISON_UNAVAILABLE');
  git('update-ref','refs/remotes/origin/main',git('rev-parse','HEAD'));
  assert.equal(readiness().status,'PASS');
  mkdirSync(join(root,'supabase','migrations'),{recursive:true});
  writeFileSync(join(root,'supabase','migrations','fixture.sql'),'-- test only\n');
  git('add','.');
  git('-c','user.name=P0 fixture','-c','user.email=p0@example.invalid','commit','-m','protected fixture');
  const protectedScope=readiness();
  assert.equal(protectedScope.status,'FAIL');
  assert.deepEqual(protectedScope.unexpectedFiles,['supabase/migrations/fixture.sql']);
 }finally{rmSync(root,{recursive:true,force:true});}
});
