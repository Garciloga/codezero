test('F3 certification: native prerequisites are checked before costly web build',()=>{
 const android=c=>main.indexOf(c);
 assert.ok(android("platforms\\android-36")<android('& npm run typecheck'));
 assert.ok(android("build-tools\\36.0.0\\aapt.exe")<android('& npm run build'));
 assert.match(main,/Stop-Gate 'Android SDK platform 36 is missing/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const main=read('scripts/orbit-x-f3-certify.ps1');
const winBuild=read('scripts/build-orbit-android.ps1');
const bash=read('scripts/orbit-x-f3-verify.sh');

test('F3 certification: only isolated F3 branch is allowed',()=>{
 assert.match(main,/git branch --show-current/);
 assert.match(main,/\$branch -ne 'feat\/orbit-x-f3-mobile-android'/);
 assert.match(main,/git rev-parse HEAD/);
});

test('F3 certification: steps are ordered tests, TS, Next build, then QA artifact',()=>{
 const sequence=['& node --test @testFiles','& npm run typecheck','& npm run build','& $androidBuild'];
 let previous=-1;
 for(const step of sequence){
  const where=main.indexOf(step);
  assert.ok(where>previous,'Missing or unordered: '+step);
  previous=where;
 }
 assert.match(main,/QA Android build or APK identity verification failed/);
});

test('F3 certification: Windows and bash gates cover identical test inventory',()=>{
 const windows=[...main.matchAll(/'(?<path>tests\/[a-z0-9-]+\.test\.mjs)'/g)].map(x=>x.groups.path);
 const linux=[...bash.matchAll(/(?<path>tests\/[a-z0-9-]+\.test\.mjs)/g)].map(x=>x.groups.path);
 assert.ok(windows.length>=12);
 assert.equal(new Set(windows).size,windows.length,'Duplicate Windows test path');
 assert.deepEqual(windows.slice().sort(),linux.slice().sort());
});

test('F3 certification: dependent package check never changes production',()=>{
 assert.match(main,/node_modules\\typescript/);
 assert.match(main,/Run npm ci in this checkout before certification/);
 assert.doesNotMatch(main,/(?:&\s*git\s+(?:push|merge|reset|checkout))|(?:&\s*vercel\s+(?:deploy|--prod))|(?:&\s*gh\s+workflow\s+run)|:app:publish/);
});

test('F3 certification: local QA artifact validation remains strict',()=>{
 assert.match(winBuild,/'-PgarcilogaReview=true'/);
 assert.match(winBuild,/com\.garciloga\.android\.review/);
 assert.match(winBuild,/1\.3\.0-review-orbit-f3/);
 assert.match(winBuild,/application-debuggable/);
 assert.match(winBuild,/Get-FileHash/);
 assert.match(main,/scripts\\build-orbit-android\.ps1/);
});

test('F3 certification: non-hardware gates never claim TalkBack certification',()=>{
 assert.match(main,/Not verified by this script: WebView hardware/);
 assert.match(main,/No GitHub Actions, merge, release signing, upload or deployment performed/);
 assert.match(main,/finally \{ Pop-Location \}/);
});
