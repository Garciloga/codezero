import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const file=resolve(root,'scripts/seed-prisma-cs-am-showcase.mjs');
const server=readFileSync(resolve(root,'lib/detroid/server.ts'),'utf8');
const progress=readFileSync(resolve(root,'lib/detroid/campaign-progress.ts'),'utf8');
const page=readFileSync(resolve(root,'app/demo-prisma/page.tsx'),'utf8');

test('QA demo preview generates 19/24 real chapter journeys without external writes',()=>{
 const run=spawnSync(process.execPath,['--experimental-strip-types',file],{
  cwd:root,encoding:'utf8',timeout:90000,
  env:{...process.env,GARCILOGA_QA_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}
 });
 assert.equal(run.status,0,run.stderr);
 const data=JSON.parse(run.stdout);
 assert.equal(data.status,'DRY_RUN_NO_WRITES');
 assert.equal(data.synthetic,true);
 assert.equal(data.chapters.completed,19);
 assert.equal(data.chapters.total,24);
 assert.equal(data.chapters.active,20);
 assert.equal(data.journeys.finished,20);
 assert.equal(data.journeys.inProgress,1);
 assert.ok(data.initialCase.delayedEffects.length>0,'delayed effects must replay');
 assert.notDeepEqual(data.initialCase.decisions,data.recoveryCase.decisions);
});

test('QA seeder rejects accidental application against production even with no key',()=>{
 const run=spawnSync(process.execPath,['--experimental-strip-types',file,'--apply'],{
  cwd:root,encoding:'utf8',timeout:90000,
  env:{...process.env,GARCILOGA_QA_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
   GARCILOGA_QA_SERVICE_ROLE_KEY:'',GARCILOGA_QA_DEMO_PASSWORD:''}
 });
 assert.notEqual(run.status,0);
 assert.match(run.stderr,/QA_PROJECT_REF_MISMATCH/);
});

test('showcase access is server-verified, QA-only and never issues real certificates',()=>{
 assert.match(server,/workspaceSandboxEnabled\(\)/);
 assert.match(server,/CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'/);
 assert.match(server,/user\.app_metadata\?\.garciloga_demo/);
 assert.match(progress,/qaDemoUnlocked/);
 assert.match(page,/session\.user\.app_metadata\?\.garciloga_demo/);
 assert.match(page,/notFound\(\)/);
 assert.doesNotMatch(page,/from\(['"]certificates['"]\)\.(insert|upsert)/);
});


test('read-only QA visual exposes all 24 scenario nodes without marking unfinished chapters completed',()=>{
 const trees=readFileSync(resolve(root,'app/demo-prisma/showcase-chapters.tsx'),'utf8');
 assert.match(trees,/CHAPTER_RELEASES\.filter\(c=>c\.status==='released'\)/);
 assert.match(trees,/const DONE=19/);
 assert.match(trees,/chapter===20\?1:0/);
 assert.match(trees,/scenario\.nodes\.map\(\(node,i\)/);
 assert.match(trees,/node\.choices\.map\(c=>/);
 assert.match(trees,/c\.later\?\.length/);
 assert.match(trees,/c\.minimumMetrics/);
 assert.match(trees,/ShowcaseInsights/);
 assert.match(trees,/state\.events\.length/);
 assert.match(page,/process\.env\.VERCEL_ENV==='preview'/);
 assert.match(page,/process\.env\.NEXT_PUBLIC_SUPABASE_URL==='https:\/\/lfbviwinvgcydgcpfezp\.supabase\.co'/);
 assert.doesNotMatch(trees,/\.(insert|update|upsert|delete)\(/);
});

test('QA persistent seed accepts semantically equal JSONB commands after PostgreSQL reordering',()=>{
 const seeder=readFileSync(file,'utf8');
 assert.match(seeder,/requestId','node','choice','reason','confidence','assistance/);
 assert.doesNotMatch(seeder,/JSON\.stringify\(current\.commands\[i\]\)/);
});
