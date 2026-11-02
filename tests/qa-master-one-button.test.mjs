import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Nara QA console is private to owner in sandbox preview and reports uncovered new routes',()=>{
 const source=read('app/internal/nara-qa/page.tsx');
 assert.match(source,/VERCEL_ENV==='preview'/);
 assert.match(source,/CODEZERO_ENVIRONMENT==='sandbox'/);
 assert.match(source,/requireOwner\(user\.id\)/);
 assert.match(source,/QA_MODULES/);
 assert.match(source,/CRITICAL_JOURNEYS/);
 assert.match(source,/workflowReady\(process\.env\.GARCILOGA_QA_DISPATCH_TOKEN\)/);
 assert.match(source,/registered/);
 assert.match(source,/latestWorkflowRun/);
 assert.match(source,/runnerUnavailable/);
 assert.match(source,/j\.runner_id===0/);
 assert.match(source,/Infraestructura bloqueada/);
 assert.match(source,/workflow_runs/);
 assert.match(source,/head_branch/);
 assert.match(source,/sha\.slice\(0,12\)/);
 assert.match(source,/requiere revisión de certificación por módulo/);
 assert.match(source,/routeBaseline\.routes/);
 assert.match(source,/NOT_COVERED/);
 assert.match(source,/method="post"/);
 assert.match(source,/disabled=\{!ready\}/);
 assert.match(source,/no aprueba automáticamente módulos/i);
});
test('one-button dispatch enforces owner authentication, same origin, QA-only and restricted workflow',()=>{
 const s=read('app/api/internal/nara-qa/run/route.ts');
 assert.match(s,/requireOwner\(user\.id\)/);
 assert.match(s,/VERCEL_ENV!=='preview'/);
 assert.match(s,/CODEZERO_ENVIRONMENT!=='sandbox'/);
 assert.match(s,/origin!==new URL\(request\.url\)\.origin/);
 assert.match(s,/GARCILOGA_QA_ONE_CLICK_ENABLED/);
 assert.match(s,/GARCILOGA_QA_DISPATCH_TOKEN/);
 assert.match(s,/actions\/workflows\/nara-qa-master-browser\.yml\/dispatches/);
 assert.match(s,/ref:QA_BRANCH/);
 assert.doesNotMatch(s,/stripe\.charges|checkout\.sessions|supabase\.auth\.admin/);
});
test('single workflow collects module plans and contract evidence but does not claim full certification',()=>{
 const s=read('.github/workflows/nara-qa-master-browser.yml');
 assert.match(s,/workflow_dispatch:/);
 assert.match(s,/qa-master-route-inventory\.mjs/);
 assert.match(s,/qa-master-contract-matrix\.mjs/);
 assert.match(s,/qa-master-browser-smoke\.mjs/);
 assert.match(s,/GARCILOGA_QA_BROWSER_TARGET_SHA: [a-f0-9]{40}/);
 assert.doesNotMatch(s,/GARCILOGA_QA_BROWSER_TARGET_SHA: \$\{\{ github\.sha/);
 assert.match(s,/environment:\s*\n\s*name: qa-master/);
 assert.match(s,/not permission to merge or deploy/);
});

test('new QA owner console and dispatcher have valid TypeScript/TSX syntax',()=>{
 for(const file of ['app/internal/nara-qa/page.tsx','app/api/internal/nara-qa/run/route.ts']){
  const transpiled=ts.transpileModule(read(file),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  assert.equal((transpiled.diagnostics??[]).filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,file);
 }
});
