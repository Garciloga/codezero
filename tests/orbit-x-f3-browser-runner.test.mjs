import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const runner=fileURLToPath(new URL('../scripts/orbit-x-f3-browser-smoke.mjs',import.meta.url));
const source=readFileSync(runner,'utf8');

function fakeChromium(body){
 const dir=mkdtempSync(join(tmpdir(),'garciloga-f3-browser-test-'));
 const binary=join(dir,'chromium');
 writeFileSync(binary,'#!/bin/sh\n'+body+'\n',{mode:0o755});
 try {
  return spawnSync(process.execPath,[runner],{
   encoding:'utf8',timeout:5000,
   env:{...process.env,CHROMIUM_BIN:binary}
  });
 }finally{rmSync(dir,{recursive:true,force:true})}
}

test('F3 browser runner: no DOM with exit 0 is BLOCKED, never PASS',()=>{
 const run=fakeChromium('exit 0');
 assert.equal(run.status,2,run.stderr);
 assert.match(run.stderr,/BLOCKED: Chromium did not complete/);
 assert.doesNotMatch(run.stdout,/PASS/);
});

test('F3 browser runner: executable failure is BLOCKED, never CSS regression',()=>{
 const run=fakeChromium('echo "launch failed" >&2\nexit 42');
 assert.equal(run.status,2,run.stderr);
 assert.match(run.stderr,/BLOCKED: Chromium did not complete/);
 assert.match(run.stderr,/exit=42/);
});

test('F3 browser runner: no network or deployment side effects',()=>{
 assert.match(source,/--disable-background-networking/);
 assert.match(source,/--user-data-dir=/);
 assert.match(source,/mkdtempSync/);
 assert.match(source,/rmSync\(dir,\{recursive:true,force:true\}\)/);
 assert.doesNotMatch(source,/\bfetch\(|https?:\/\/|git push|deploy|gradlew|:app:assembleRelease/);
});
