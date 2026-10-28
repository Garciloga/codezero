#!/usr/bin/env node
/**
 * Offline Detroid candidate gate. Read-only against Git and remote services.
 * No deploy, migration, Supabase write or workflow dispatch.
 * Default: scoped Node tests. --full additionally runs tsc and a LOCAL build.
 * NEVER treat this script alone as evidence of browser, JWT/RLS or database QA.
 */
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const ALLOWED_BRANCHES=new Set(['feat/detroid-chat-06-integracion','feat/detroid-chat-06-reconciled-dba','integration/p0-prisma-mobile-support-20261028']);
const tests=[
 'tests/detroid-causal-analysis.test.mjs',
 'tests/detroid-scenarios-batch-06.test.mjs',
 'tests/detroid-comparison-snapshot.test.mjs',
 'tests/detroid-comparison-snapshot-service.test.mjs',
 'tests/detroid-enterprise-analytics.test.mjs',
 'app/components/detroid/experience/integration-gates.test.mjs',
 'tests/detroid-front1-crossmodule-contracts.test.mjs',
 'tests/detroid-scenarios-batch-05.test.mjs',
 'tests/detroid-front3-adaptive-pipeline.test.mjs',
 'tests/detroid-enterprise-evaluation.test.mjs',
 'app/components/detroid/experience/enterprise-projection.test.mjs',
 'tests/detroid-causal-audit.test.mjs',
 'tests/detroid-comparison-presentation.test.mjs',
 'tests/detroid-comparison-presentation-service.test.mjs',
 'tests/detroid-scenarios-batch-04.test.mjs',
 'tests/detroid-front3-passport.test.mjs',
 'tests/detroid-front3-competency-twin.test.mjs',
 'tests/detroid-front3-competency-twin-cohort.test.mjs',
 'tests/detroid-enterprise-team-simulation.test.mjs',
 'tests/detroid-comparison-wire-integration.test.mjs',
 'app/components/detroid/experience/competency-projection.test.mjs',
 'tests/detroid-comparison-signals.test.mjs',
 'tests/detroid-saved-comparison-service.test.mjs',
 'tests/detroid-scenarios-batch-01.test.mjs',
 'tests/detroid-scenarios-batch-02.test.mjs',
 'tests/detroid-scenarios-batch-03.test.mjs',
 'tests/detroid-front3-competencies.test.mjs',
 'tests/detroid-front3-recommendations.test.mjs',
 'tests/detroid-front3-adaptive-academy.test.mjs',
 'tests/detroid-enterprise-contracts.test.mjs',
 'tests/detroid-enterprise-editor.test.mjs',
 'tests/detroid-enterprise-versioning.test.mjs',
 'tests/detroid-enterprise-anchor-integration.test.mjs',
 'tests/detroid-exploration-presentation.test.mjs',
 'tests/detroid-integration-contracts.test.mjs',
 'tests/detroid-workstreams-gate.test.mjs',
 'app/components/detroid/experience/contracts.test.mjs',
 'app/components/detroid/experience/tree-projection.test.mjs',
 'app/components/detroid/experience/comparison-projection.test.mjs',
 'tests/detroid-scenarios-batch-07.test.mjs',
 'tests/detroid-comparison-snapshot-structure.test.mjs',
 'tests/detroid-enterprise-lineage-preflight.test.mjs',
 'app/components/detroid/experience/integration-real-contracts.test.mjs',
 'app/components/detroid/experience/surface-contract.test.mjs',
 'tests/detroid-scenarios-batch-08.test.mjs',
 'tests/detroid-comparison-policy-hardening.test.mjs',
 'tests/detroid-enterprise-integrity-gate.test.mjs',
 'app/components/detroid/experience/comparison-front5-wire-contract.test.mjs',
 'tests/detroid-scenarios-batch-09.test.mjs',
 'app/components/detroid/experience/aggregate-privacy.test.mjs',
 'app/components/detroid/experience/comparison-differences.test.mjs',
 'tests/detroid-causal-audit-service.test.mjs',
 'tests/detroid-attempt-comparison-lifecycle.test.mjs',
 'tests/detroid-scenarios-batch-10.test.mjs',
 'tests/detroid-scenarios-batch-11.test.mjs',
 'tests/detroid-scenarios-batch-12.test.mjs',
 'tests/detroid-enterprise-read-guard.test.mjs',
 'tests/detroid-enterprise-seat-visibility.test.mjs',
 'app/components/detroid/experience/public-experience.test.mjs',
 'app/components/detroid/experience/competency-public.test.mjs',
 'app/components/detroid/experience/competency-surface.test.mjs',
 'app/components/detroid/experience/public-experience-surface.test.mjs',
 'tests/detroid-reconciled-candidate-contract.test.mjs',
 'app/components/detroid/experience/causal-effect-id.test.mjs',
 'app/components/detroid/experience/engine-to-ui.test.mjs',
 'app/components/detroid/experience/enterprise-public-status.test.mjs',
 'app/components/detroid/experience/enterprise-public.test.mjs',
 'app/components/detroid/experience/enterprise-surface.test.mjs',
 'app/components/detroid/experience/journey-input-guards.test.mjs',
 'app/components/detroid/experience/journey-input-surface.test.mjs',
 'app/components/detroid/experience/metric-names-public.test.mjs',
 'app/components/detroid/experience/metric-names-surface.test.mjs',
 'app/components/detroid/experience/public-comparison-surface.test.mjs',
 'app/components/detroid/experience/public-comparison.test.mjs',
 'app/components/detroid/experience/public-experience-causality.test.mjs',
 'app/components/detroid/experience/public-view-kind.test.mjs',
 'app/components/detroid/experience/public-view-projections.test.mjs',
 'app/components/detroid/experience/public-view-ready.test.mjs',
 'tests/detroid-attempt-lifecycle-access.test.mjs',
 'tests/detroid-comparison-final-access.test.mjs',
 'tests/detroid-exploration-presentation-service.test.mjs',
 'tests/detroid-front1-handoff-check.test.mjs',
 'tests/detroid-front1-handoff-manifest.test.mjs',
 'tests/detroid-legacy-exploration-access.test.mjs',
 'tests/detroid-motor-scale.test.mjs',
 'tests/detroid-private-boundary-matrix.test.mjs',
 'tests/detroid-private-read-services.test.mjs',
 'tests/detroid-scenarios-batch-13.test.mjs',
];
const args=new Set(process.argv.slice(2));
if([...args].some(arg=>!['--full','--help'].includes(arg))){
 console.error('Usage: node scripts/detroid-integration-qa.mjs [--full]');
 process.exit(2);
}
if(args.has('--help')){
 console.log('Run 88 Detroid/front 01-06 reconciled test files plus the DBA gate locally. --full additionally runs typecheck and build. No deploy. Logs go to OS temp.');
 process.exit(0);
}
function git(...params){
 const r=spawnSync('git',params,{encoding:'utf8',timeout:10_000});
 return r.status===0?r.stdout.trim():null;
}
const root=git('rev-parse','--show-toplevel');
const branch=git('branch','--show-current');
const sha=git('rev-parse','HEAD');
if(!root||!ALLOWED_BRANCHES.has(branch)||!sha){
 console.error('BLOCKED: must run on a controlled Detroid integration branch. Branch: '+(branch??'unknown'));
 process.exit(2);
}
const absent=tests.filter(file=>!existsSync(resolve(root,file)));
if(absent.length){
 console.error('BLOCKED: required tests absent from candidate checkout:',absent.join(', '));
 process.exit(2);
}
const dir=join(tmpdir(),'detroid-qa-'+sha.slice(0,12)+'-'+Date.now());
mkdirSync(dir,{recursive:true});
const results=[];
function execute(label,command,params,timeout){
 const start=Date.now();
 const run=spawnSync(command,params,{cwd:root,encoding:'utf8',timeout,maxBuffer:40*1024*1024,
  env:{...process.env,NODE_ENV:label==='build'?'production':'test',CODEZERO_DETROID:'0',DETROID_PG_TEST_DSN:'',DETROID_PG_TEST_DISPOSABLE:''}});
 const log=(run.stdout??'')+(run.stderr??'');
 writeFileSync(join(dir,label+'.log'),log);
 const status=run.error?.code==='ENOENT'?'BLOCKED':run.status===0?'PASS':'FAIL';
 const result={label,status,exitCode:run.status,signal:run.signal??null,error:run.error?.message??null,durationMs:Date.now()-start};
 results.push(result);
 console.log(label+': '+status+' ('+result.durationMs+'ms); '+join(dir,label+'.log'));
 return status==='PASS';
}
const detroidOk=execute('detroid-tests',process.execPath,['--experimental-strip-types','--test',...tests],600_000);
// The candidate includes DBA migrations/RPC contracts. Test those on the SAME
// local checkout, without remote Supabase or optional Docker/psql activity.
const dbaOk=execute('dba-gate',process.execPath,['scripts/detroid-dba-gate.mjs'],600_000);
if(args.has('--full')&&detroidOk&&dbaOk){
 if(execute('typecheck','npm',['run','typecheck'],300_000)){
  execute('build','npm',['run','build'],600_000);
 }
}
const output={branch,sha,localOnly:true,prCertified:false,remoteRlsTested:false,browserTested:false,
 fullRequested:args.has('--full'),testFiles:tests.length,results,artifactDirectory:dir};
writeFileSync(join(dir,'summary.json'),JSON.stringify(output,null,2)+'\n');
console.log('SHA '+sha+' | Evidence: '+join(dir,'summary.json'));
process.exit(results.every(r=>r.status==='PASS')?0:1);
