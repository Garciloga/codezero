import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const runner=new URL('../scripts/internal-browser-qa.mjs',import.meta.url);
const code=readFileSync(runner,'utf8');

test('multi-role browser QA runner parses in the current Node runtime',()=>{
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',fileURLToPath(runner)],{
    stdio:'pipe',timeout:12000
  }));
});

test('browser QA limits target to confirmed exact preview host or localhost',()=>{
  assert.match(code,/GARCILOGA_INTERNAL_QA_HOST/);
  assert.match(code,/\.vercel\.app/);
  assert.match(code,/target\.pathname==='\/'/);
  assert.match(code,/!target\.username/);
  assert.match(code,/dest\.origin!==origin/);
});

test('browser QA rejects writes, secrets in repo and unsafe fixture absence',()=>{
  assert.match(code,/!\['GET','HEAD'\]\.includes\(req\.method\(\)\)/);
  assert.match(code,/storageState:files\[role\]/);
  assert.match(code,/isAbsolute\(path\)/);
  assert.match(code,/repositoryRoot/);
  assert.match(code,/VERCEL_OIDC_TOKEN/);
  assert.match(code,/if\(token\)headers\['x-vercel-trusted-oidc-idp-token'\]=token/);
  assert.doesNotMatch(code,/console\.log\(.*(?:token|path|storageState)/);
});

test('role matrix includes owner, finance, staff and outsider',()=>{
  for(const role of ['owner','finance','staff','outsider'])
    assert.match(code,new RegExp('GARCILOGA_INTERNAL_'+role.toUpperCase()+'_STATE'));
  assert.match(code,/\/internal\/team/);
  assert.match(code,/\/internal\/finance/);
  assert.match(code,/non-internal user cannot access platform center/);
  assert.match(code,/owner-only staff forms/);
});

test('mobile and accessibility regressions are explicit',()=>{
  assert.match(code,/\[320,360,390,412\]/);
  assert.match(code,/scrollWidth/);
  assert.match(code,/unlabeled===0/);
  assert.match(code,/axe\.run/);
  assert.match(code,/wcag21aa/);
  assert.match(code,/pageerror/);
});

test('Windows QA launcher uses fixed preview, private local sessions and never prints OIDC',()=>{
  const ps1=readFileSync(new URL('../scripts/run-internal-browser-qa.ps1',import.meta.url),'utf8');
  assert.match(ps1,/codezero-po1vvatip-codezerov1\.vercel\.app/);
  assert.match(ps1,/cdf2b5c7310453e26dbb657e7a4657a3237b8880/);
  assert.match(ps1,/GARCILOGA_INTERNAL_/);
  assert.match(ps1,/Read-Host/);
  assert.match(ps1,/IsPathRooted/);
  assert.match(ps1,/repository/);
  assert.match(ps1,/--env-file=\.env\.local/);
  assert.match(ps1,/node @nodeArgs 'scripts\/internal-browser-qa\.mjs'/);
  assert.doesNotMatch(ps1,/Write-Host.*\$env:VERCEL_OIDC_TOKEN/);
  assert.doesNotMatch(ps1,/Set-ExecutionPolicy/);
});

test('interactive QA capture remains local-only, origin-scoped and profile-separated',()=>{
  const code=readFileSync(new URL('../scripts/capture-internal-qa-state.mjs',import.meta.url),'utf8');
  const wizard=readFileSync(new URL('../scripts/capture-internal-qa-states.ps1',import.meta.url),'utf8');
  const launcher=readFileSync(new URL('../scripts/run-internal-browser-qa.ps1',import.meta.url),'utf8');
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',fileURLToPath(new URL('../scripts/capture-internal-qa-state.mjs',import.meta.url))],{stdio:'pipe',timeout:12000}));
  assert.match(code,/process\.platform==='win32'/);
  assert.match(code,/VERCEL_OIDC_TOKEN/);
  assert.match(code,/Garciloga-QA-Sessions/);
  assert.match(code,/LOCALAPPDATA/);
  assert.match(code,/mode:0o600/);
  assert.match(code,/flag:'wx'/);
  assert.match(code,/browser\.newContext/);
  assert.match(code,/headless:false/);
  assert.match(code,/x-vercel-trusted-oidc-idp-token/);
  assert.match(code,/request\.url\(\)\)\.origin!==origin/);
  assert.match(code,/origins:state\.origins\.filter\(o=>o\.origin===origin\)/);
  assert.match(code,/outsidePhysical/);
  assert.match(code,/Press ENTER after you have finished/);
  assert.match(wizard,/foreach \(\$role in @\('owner','finance','staff','outsider'\)\)/);
  assert.match(wizard,/capture-internal-qa-state\.mjs/);
  assert.match(launcher,/Garciloga-QA-Sessions/);
  assert.match(launcher,/private QA session found in LOCALAPPDATA/);
  assert.match(launcher,/verify-internal-qa-session-target\.mjs/);
  assert.match(launcher,/recapture instead of using old sessions/);
  assert.doesNotMatch(code,/console\.log\(\s*(?:token|state|appState|JSON\.stringify\(state)/);
  assert.doesNotMatch(wizard,/Write-Host[^\n]*\$env:VERCEL_OIDC_TOKEN/);
});
