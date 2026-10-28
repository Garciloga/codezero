#!/usr/bin/env node
/**
 * Read-only reproducible P0 gate. Never calls production APIs or deploys.
 *
 * Usage:
 *   node scripts/p0-readiness-check.mjs
 *   node scripts/p0-readiness-check.mjs --full
 *
 * --full enables npm run typecheck and npm run build with inert placeholder env;
 * it still cannot certify RLS, Stripe Test, Android or production.
 */
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import process from 'node:process';

const root=resolve(import.meta.dirname,'..');
const full=process.argv.includes('--full');
if(process.argv.slice(2).some(arg=>arg!=='--full')){
 console.error('Usage: node scripts/p0-readiness-check.mjs [--full]');
 process.exitCode=2;
}else{
 const git=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
 const branch=spawnSync('git',['branch','--show-current'],{cwd:root,encoding:'utf8'});
 const evidence={
  protocol:'garciloga-p0-qa-v1',sha:git.status===0?git.stdout.trim():null,
  branch:branch.status===0?branch.stdout.trim():null,
  timestamp:new Date().toISOString(),full,
  results:[],
  pendingExternalGates:[
   'SQL RPCs/RLS on disposable PostgreSQL',
   'Independent 20-client PostgreSQL capacity and lock test in local disposable cluster',
   'Stripe Test invoice and coupon redemptions (no live charges)',
   'Prisma #262 server-side entitlements and chapter authorization',
   'Desktop/Android visual and interaction review',
   'GitHub CI, Security and Release evidence PASS for exact SHA'
  ]
 };
 // Windows npm is typically a .cmd shim; spawnSync('npm') cannot resolve it
 // without a shell. Prefer the actual npm CLI launched by Node, including
 // when running under npm run test:p0:readiness (npm_execpath is supplied).
 // The cmd.exe fallback only receives fixed internal npm script arguments.
 const spawnChecked=(cmd,args,env=process.env)=>{
  const options={cwd:root,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024};
  if(cmd==='npm'){
   const npmCli=process.env.npm_execpath;
   if(npmCli&&existsSync(npmCli))
    return spawnSync(process.execPath,[npmCli,...args],options);
   if(process.platform==='win32'){
    if(args.length!==2||args[0]!=='run'||!['typecheck','build'].includes(args[1]))
     throw Error('UNSUPPORTED_NPM_SCRIPT');
    return spawnSync(process.env.ComSpec||'cmd.exe',
     ['/d','/s','/c','npm run '+args[1]],options);
   }
  }
  return spawnSync(cmd,args,options);
 };
 const check=(name,cmd,args,env=process.env)=>{
  const r=spawnChecked(cmd,args,env);
  const result={check:name,status:r.status===0?'PASS':'FAIL',exitCode:r.status,stderr:(r.stderr??'').slice(-1200),stdout:(r.stdout??'').slice(-1200)};
  if(r.error){result.status='BLOCKED';result.error=String(r.error);}
  evidence.results.push(result);
 };
 const lockfile=existsSync(resolve(root,'package-lock.json'));
 const deps=existsSync(resolve(root,'node_modules','next'));
 // Isolated worktrees may have no local 'main' branch at all.
 // Compare against the PR's remote-tracking base, never the current branch
 // or an implicit empty diff. Missing remote reference stays BLOCKED.
 const isolationBase='refs/remotes/origin/main';
 const changedFiles=spawnSync('git',['diff','--name-only',isolationBase+'...HEAD'],{cwd:root,encoding:'utf8'});
 const paths=changedFiles.status===0?changedFiles.stdout.split('\n').filter(Boolean):[];
 const productionFiles=paths.filter(p=>p==='app/api/stripe/checkout/route.ts'||p==='app/api/stripe/webhook/route.ts'||p.startsWith('supabase/migrations/')||p.startsWith('app/api/stripe/webhooks/'));
 evidence.results.push({check:'Production payment and migration isolation',
  status:changedFiles.status!==0?'BLOCKED':productionFiles.length?'FAIL':'PASS',
  comparisonBase:isolationBase,
  ...(changedFiles.status!==0?{reason:'BASE_COMPARISON_UNAVAILABLE',stderr:(changedFiles.stderr??'').slice(-500)}:{}),
  unexpectedFiles:productionFiles});
 evidence.results.push({check:'Node installed',
  status:process.versions.node?'PASS':'BLOCKED',
  nodeVersion:process.versions.node});
 check('P0 unit and SQL draft static tests','node',['--test',
  'tests/p0-commercial-policy.test.mjs',
  'tests/p0-assigned-position-access.test.mjs',
  'tests/p0-discount-authoring.test.mjs',
  'tests/p0-stripe-upgrade-quote.test.mjs',
  'tests/p0-sql-draft-structure.test.mjs',
  'tests/p0-position-evidence.test.mjs',
  'tests/p0-prisma-starter-view.test.mjs',
  'tests/p0-enterprise-action-policy.test.mjs',
  'tests/p0-position-sql-guard.test.mjs',
  'tests/p0-discount-reservation-sql.test.mjs',
  'tests/p0-qa-fixtures.test.mjs',
  'tests/p0-learning-reviewer-access.test.mjs',
  'tests/p0-support-ticket-history.test.mjs',
  'tests/p0-review-route-guards.test.mjs',
  'tests/p0-mixed-route-guards.test.mjs',
  'tests/p0-advanced-route-guards.test.mjs',
  'tests/p0-stripe-test-coupon.test.mjs',
  'tests/p0-stripe-coupon-route-guards.test.mjs',
  'tests/p0-manual-gate-status.test.mjs',
  'tests/p0-strict-timestamp.test.mjs',
  'tests/p0-disposable-postgres-target.test.mjs',
  'tests/p0-postgres-concurrency-contract.test.mjs',
  'tests/p0-docker-concurrency-contract.test.mjs',
  'tests/p0-readiness-windows-npm.test.mjs']);
 if(full){
  if(!deps||!lockfile){
   evidence.results.push({check:'TypeScript project',status:'BLOCKED',reason:'Dependencies missing; run npm ci in isolated local checkout'});
   evidence.results.push({check:'Disposable PostgreSQL P0 integration',status:'BLOCKED',reason:'PGlite dependency missing; run npm ci in isolated checkout'});
   evidence.results.push({check:'Next.js production build',status:'BLOCKED',reason:'Dependencies missing'});
  }else{
   check('TypeScript project','npm',['run','typecheck']);
   check('Disposable PostgreSQL P0 integration','node',['scripts/p0-draft-db-check.mjs']);
   // Next.js may import .env files during build; block execution when a real
   // local configuration is present. Use a disposable clean checkout instead.
   const localEnvFiles=['.env','.env.local','.env.production','.env.production.local','.env.test','.env.test.local'];
   const foundEnvFiles=localEnvFiles.filter(p=>existsSync(resolve(root,p)));
   if(foundEnvFiles.length){
    evidence.results.push({check:'Next.js production build',status:'BLOCKED',reason:'Environment files present; use a disposable checkout without real credentials',foundEnvFiles});
   }else{
   // Explicitly neutralize credential variables inherited from the shell.
   const buildEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(STRIPE_|GARCILOGA_STRIPE_|SUPABASE_|NEXT_PUBLIC_SUPABASE_|DATABASE_URL$|POSTGRES_|SERVICE_ROLE_|OPENAI_API_KEY$)/.test(k)));
   check('Next.js production build','npm',['run','build'],{
     ...buildEnv,STRIPE_SECRET_KEY:'sk_test_p0_placeholder',
     NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',
     NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_qa_placeholder',
     SUPABASE_SECRET_KEY:'sb_secret_qa_placeholder',
     CODEZERO_ENVIRONMENT:'sandbox',
     CODEZERO_WORKSPACE_SANDBOX:'0',
     GARCILOGA_P0_DISCOUNT_OWNER:'0',
     GARCILOGA_P0_DISCOUNT_PREVIEW:'0',
     GARCILOGA_P0_UPGRADE_PREVIEW:'0',
     GARCILOGA_P0_POSITION_LOCK:'0',
   });
   }
  }
 }else{
  evidence.results.push({check:'TypeScript project',status:'BLOCKED',reason:'Use --full in isolated checkout'});
  evidence.results.push({check:'Next.js production build',status:'BLOCKED',reason:'Use --full in isolated checkout'});
 }
 evidence.summary={
  pass:evidence.results.filter(r=>r.status==='PASS').length,
  fail:evidence.results.filter(r=>r.status==='FAIL').length,
  blocked:evidence.results.filter(r=>r.status==='BLOCKED').length,
  arrivalEligible:false
 };
 if(evidence.results.some(r=>r.status==='FAIL'))process.exitCode=1;
 else if(evidence.results.some(r=>r.status==='BLOCKED')||evidence.pendingExternalGates.length)process.exitCode=2;
 console.log(JSON.stringify(evidence,null,2));
}
