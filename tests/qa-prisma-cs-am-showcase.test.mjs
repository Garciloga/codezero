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


test('read-only QA visual exposes every node and never marks incomplete chapters as completed',()=>{
 const trees=readFileSync(resolve(root,'app/demo-prisma/showcase-chapters.tsx'),'utf8');
 const engine=readFileSync(resolve(root,'lib/detroid/qa-showcase-traces.ts'),'utf8');
 assert.match(engine,/CHAPTER_RELEASES\.filter\(c=>c\.status==='released'\)/);
 assert.match(engine,/QA_SHOWCASE_DONE=19/);
 assert.match(engine,/chapter===20\?1:0/);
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

test('all 24 actual PRISMA scenarios replay in the QA preview with exactly 19 completed',()=>{
 const check=[
  "import {showcaseChapters} from './lib/detroid/qa-showcase-traces.ts';",
  "const a=showcaseChapters();",
  "console.log(JSON.stringify({total:a.length,complete:a.filter(x=>x.release.chapter<=19&&x.state.finished).length,",
  "active:a.filter(x=>x.release.chapter===20&&!x.state.finished&&x.state.events.length===1).length,",
  "pending:a.filter(x=>x.release.chapter>20&&x.state.events.length===0).length}));"
 ].join('');
 const run=spawnSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',check],{
  cwd:root,encoding:'utf8',timeout:90000
 });
 assert.equal(run.status,0,run.stderr);
 assert.deepEqual(JSON.parse(run.stdout),{total:24,complete:19,active:1,pending:4});
});

test('QA persistent seed accepts semantically equal JSONB commands after PostgreSQL reordering',()=>{
 const seeder=readFileSync(file,'utf8');
 assert.match(seeder,/requestId','node','choice','reason','confidence','assistance/);
 assert.doesNotMatch(seeder,/JSON\.stringify\(current\.commands\[i\]\)/);
});


test('production PRISMA showcase permits only an active server-verified platform owner',async()=>{
 const {ownerPrismaShowcaseAllowed}=await import('../lib/detroid/private-showcase-access.ts');
 const prod={
  VERCEL_ENV:'production',CODEZERO_WORKSPACE_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',
  NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'
 };
 assert.equal(ownerPrismaShowcaseAllowed(prod,{role:'owner',status:'active'},true),true);
 for(const role of ['admin','user','learner','staff']){
  assert.equal(ownerPrismaShowcaseAllowed(prod,{role,status:'active'},true),false,role);
 }
 assert.equal(ownerPrismaShowcaseAllowed(prod,null,true),false,'anonymous');
 assert.equal(ownerPrismaShowcaseAllowed(prod,{role:'owner',status:'inactive'},true),false,'inactive');
 assert.equal(ownerPrismaShowcaseAllowed(prod,{role:'owner',status:'active'},false),false,'unverified');
 assert.equal(ownerPrismaShowcaseAllowed({...prod,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co'},{role:'owner',status:'active'},true),false,'wrong database');
 assert.equal(ownerPrismaShowcaseAllowed({...prod,VERCEL_ENV:'preview'},{role:'owner',status:'active'},true),false,'wrong environment');
 assert.equal(ownerPrismaShowcaseAllowed({...prod,CODEZERO_WORKSPACE_PRODUCTION:'0'},{role:'owner',status:'active'},true),false,'flag disabled');
});

test('production route validates owner on server, includes only private owner navigation, and never issues certificates',()=>{
 const page=readFileSync(resolve(root,'app/demo-prisma/page.tsx'),'utf8');
 const admin=readFileSync(resolve(root,'app/admin/page.tsx'),'utf8');
 assert.match(page,/await requireOwner\(session\.user\.id\)/);
 assert.match(page,/ownerPrismaShowcaseAllowed\(process\.env/);
 assert.match(page,/if\(!qaPreview&&!boundDemo&&!ownerProduction\)notFound\(\)/);
 assert.match(page,/const showcaseVisible=qaPreview\|\|ownerProduction/);
 assert.match(page,/showcaseVisible&&<ShowcaseChapterTrees/);
 assert.match(page,/showcaseVisible&&<ShowcasePortfolio/);
 assert.match(admin,/operatorRole==='owner'&&<a className="btn secondary" href="\/demo-prisma"/);
 assert.doesNotMatch(page,/from\(['"]certificates['"]\)\.(insert|upsert)/);
});
