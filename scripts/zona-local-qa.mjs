#!/usr/bin/env node
/** Executable local evidence, independent of GitHub Actions. Never deploys,
 * dispatches workflows, changes remote schemas or accesses account credentials.
 * The Docker restore stage uses only disposable synthetic data, no network. */
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {allPayloads} from './draft-course-import-payload.mjs';

if(process.argv.length>2){console.error('Usage: npm run qa:zona:local');process.exit(2);}
function git(...args){const r=spawnSync('git',args,{encoding:'utf8'});if(r.status!==0)throw Error('Git metadata unavailable');return r.stdout.trim();}
const root=git('rev-parse','--show-toplevel'),sha=git('rev-parse','HEAD');
if(git('status','--porcelain')){console.error('BLOCKED: commit the exact candidate before collecting local evidence.');process.exit(2);}
const artifactDirectory=mkdtempSync(join(tmpdir(),'zona-local-'+sha.slice(0,12)+'-'));
const tests=[...readdirSync(join(root,'tests')).filter(n=>n.endsWith('.test.mjs')).map(n=>'tests/'+n),
 ...readdirSync(join(root,'app/components/detroid/experience')).filter(n=>n.endsWith('.test.mjs')).map(n=>'app/components/detroid/experience/'+n)].sort();
const results=[];
const env={...process.env,CODEZERO_DETROID:'0',CODEZERO_DETROID_EXPERIENCE:'0',GARCILOGA_BUILD_CPUS:'2'};
// Keep Docker pointed at the checked local daemon, never a saved remote context.
for(const key of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'])delete env[key];
env.DOCKER_HOST='unix:///var/run/docker.sock';
const stages=[
 ['unit-integration',process.execPath,['--max-old-space-size=1024','--test','--test-concurrency=2',...tests],1_200_000],
 ['localization',process.execPath,['--max-old-space-size=768','scripts/localization-audit.mjs'],180_000],
 ['academy-interface-localization',process.execPath,['scripts/academy-translation-audit.mjs'],60_000],
 ['lint-types','npm',['run','lint'],300_000],
 ['next-build','npm',['run','build'],900_000],
 ['prisma-postgres-model','npm',['run','test:detroid-db'],300_000],
 ['academy-database','npm',['run','test:review:database'],600_000],
 ['postgres-dump-restore',process.execPath,['scripts/review-course-restore.mjs'],300_000],
 ['prisma-responsive-browser',process.execPath,['scripts/prisma-experience-browser-qa.mjs'],300_000],
 ['prisma-player-browser',process.execPath,['scripts/detroid-player-browser-qa.mjs'],300_000],
];
for(const [stage,command,args,timeout]of stages){
 const started=Date.now();console.log('RUN '+stage);
 const r=spawnSync(command,args,{cwd:root,env,encoding:'utf8',maxBuffer:64*1024*1024,timeout});
 const log=(r.stdout??'')+(r.stderr??'');writeFileSync(join(artifactDirectory,stage+'.log'),log);
 const infrastructure=r.error||r.signal||/Cannot connect to the Docker daemon|No such image:|Executable doesn't exist|browserType\.launch:.*(ENOENT|Host system is missing)/.test(log);
 const status=r.status===0?'PASS':infrastructure?'BLOCKED':'FAIL';
 const result={stage,status,exitCode:r.status,signal:r.signal??null,errorCode:r.error?.code??null,durationMs:Date.now()-started};
 results.push(result);console.log(JSON.stringify(result));
 writeFileSync(join(artifactDirectory,'progress.json'),JSON.stringify({sha,results},null,2)+'\n');
}
const missingCourseTranslations=allPayloads().filter(c=>c.units.some(u=>['en','pt','fr'].some(l=>!u.translations[l])))
 .map(c=>({course:c.course_key,units:c.unit_count}));
const technicalStatus=results.some(r=>r.status==='FAIL')?'FAIL':results.some(r=>r.status==='BLOCKED')?'BLOCKED':'PASS';
const summary={sha,branch:git('branch','--show-current'),technicalStatus,results,testFiles:tests.length,artifactDirectory,
 sourceCleanAtStart:true,worktreeDirtyAtEnd:!!git('status','--porcelain'),githubActionsUsed:false,
 missingCourseTranslations,missingTranslatedUnits:missingCourseTranslations.reduce((n,c)=>n+c.units,0),
 externalAcceptance:{authenticatedE2E:'pending, not mandatory for merge by owner decision',
  realProjectRecovery:'pending: DB/Auth/Storage backup access and isolated target',androidPhysicalAndCommercialSignature:'pending'},
 localBrowserIdentity:'simulated; does not certify real Next cookies/JWT',
 releaseReady:false,deployAuthorized:false,deployed:false,remoteMigrationsApplied:false};
writeFileSync(join(artifactDirectory,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({sha,technicalStatus,evidence:join(artifactDirectory,'summary.json'),releaseReady:false}));
process.exitCode=technicalStatus==='PASS'?0:technicalStatus==='BLOCKED'?2:1;
