#!/usr/bin/env node
/** Local counterpart of the non-browser CI/Security commands. No workflow
 * dispatch, GitHub status spoofing, remote SQL or deployment. Dependencies and
 * unit/build checks are recorded by qa:zona:local, not installed or rerun here. */
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,openSync,closeSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

if(process.argv.length>2){console.error('Usage: npm run qa:zona:ci-local');process.exit(2);}
const git=(...args)=>{const r=spawnSync('git',args,{encoding:'utf8'});if(r.status!==0)throw Error('Git unavailable');return r.stdout.trim();};
if(git('status','--porcelain')){console.error('BLOCKED: commit the candidate before collecting local CI evidence.');process.exit(2);}
const sha=git('rev-parse','HEAD'),artifactDirectory=mkdtempSync(join(tmpdir(),'zona-ci-local-'+sha.slice(0,12)+'-'));
const securityBin=process.env.GARCILOGA_SECURITY_BIN;
const securityTool=name=>securityBin?join(securityBin,name):name;
const env={...process.env,SEMGREP_SEND_METRICS:'off',SEMGREP_ENABLE_VERSION_CHECK:'0',
 SEMGREP_SETTINGS_FILE:join(artifactDirectory,'semgrep-settings.yml'),SEMGREP_LOG_FILE:join(artifactDirectory,'semgrep.log'),XDG_CACHE_HOME:join(artifactDirectory,'cache')};
if(securityBin)env.PATH=securityBin+':'+process.env.PATH;
const dbScripts=[
 'workspace-db-check','account-personalization-db-check','company-teams-db-check',
 'social-workflows-db-check','owner-support-db-check','mixed-role-db-check','operations-db-check',
 'growth-db-check','platform-usage-db-check','position-db-check','verified-learning-rpc-db-check',
 'draft-course-assignment-db-check','roadmap-draft-gate','brand-audit','suggestions-db-check',
 'audit-published-positions','support-block-db-check','operation-monitor-db-check','support-workflow-db-check',
 'learning-flow-route-check','learning-integrations-db-check','customer-success-db-check',
 'role-training-db-check','profile-registration-db-check','recovery-local-check','migration-baseline-check',
];
const snapshot=join(artifactDirectory,'source');mkdirSync(snapshot);
const archive=join(artifactDirectory,'source.tar');
for(const [command,args]of [['git',['archive','HEAD','-o',archive]],['tar',['-xf',archive,'-C',snapshot]]]){const r=spawnSync(command,args,{stdio:'inherit'});if(r.status!==0)throw Error('Clean source export failed');}
delete env.CODEZERO_DB_CHECK_MIGRATION;delete env.CODEZERO_ROLE_TRAINING_MIGRATION;
const stages=[
 ['dependency-audit','npm',['audit','--audit-level=low','--json'],{}],
 ['security-tool-versions',securityTool('python'),['-c','import importlib.metadata as m; assert m.version("semgrep")=="1.179.0"; assert m.version("detect-secrets")=="1.5.0"; print("Pinned security versions verified")'],{}],
 ['semgrep-config',securityTool('semgrep'),['scan','--validate','--config','.security/semgrep.yml','--metrics','off','--disable-version-check'],{}],
 ['semgrep-source',securityTool('semgrep'),['scan','--config','.security/semgrep.yml','--metrics','off','--disable-version-check','--error','--strict','app','lib'],{}],
 ['semgrep-rule-tests',securityTool('semgrep'),['scan','--test','--config','.security/semgrep.yml','--metrics','off','--disable-version-check','.security/semgrep.tsx'],{}],
 ['secret-scan',securityTool('python'),['scripts/security-secrets.py'],{}],
 ...dbScripts.map(name=>[name,process.execPath,['--max-old-space-size=1024','scripts/'+name+'.mjs'],
  name==='company-teams-db-check'?{CODEZERO_OWNER_SEATS_CHECK:'1'}:name==='role-training-db-check'?{CODEZERO_PROFESSIONAL_ROUTES_CHECK:'1'}:{}]),
];
const results=[];
for(const [stage,command,args,extra]of stages){
 console.log('RUN '+stage);const start=Date.now(),logFile=join(artifactDirectory,stage+'.log'),fd=openSync(logFile,'w',0o600);
 let r;try{r=spawnSync(command,args,{cwd:stage==='secret-scan'?snapshot:process.cwd(),env:{...env,...extra},stdio:['ignore',fd,fd],timeout:600_000});}finally{closeSync(fd);}
 const log=readFileSync(logFile,'utf8');
 const blocked=r.error||r.signal||/PermissionError|Permission denied|No module named|command not found/.test(log);
 const result={stage,status:r.status===0?'PASS':blocked?'BLOCKED':'FAIL',exitCode:r.status,signal:r.signal??null,errorCode:r.error?.code??null,durationMs:Date.now()-start};
 results.push(result);console.log(JSON.stringify(result));writeFileSync(join(artifactDirectory,'progress.json'),JSON.stringify({sha,results},null,2)+'\n');
}
const status=results.some(r=>r.status==='FAIL')?'FAIL':results.some(r=>r.status==='BLOCKED')?'BLOCKED':'PASS';
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
writeFileSync(join(artifactDirectory,'summary.json'),JSON.stringify({sha,status,artifactDirectory,results,
 workflowSources:{ci:hash('.github/workflows/ci.yml'),security:hash('.github/workflows/security.yml')},
 sourceDirty:!!git('status','--porcelain'),githubActionsUsed:false,remoteWrites:false,deployed:false,
 coverage:'Local static security, npm audit and isolated SQL counterparts; install/unit/build/local browser stages belong to qa:zona:local. No real Auth or Android physical certification.'},null,2)+'\n');
console.log(JSON.stringify({sha,status,evidence:join(artifactDirectory,'summary.json')}));
process.exitCode=status==='PASS'?0:status==='BLOCKED'?2:1;
