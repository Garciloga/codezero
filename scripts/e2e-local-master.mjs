#!/usr/bin/env node
/** Garciloga local QA master. No GitHub Actions, deployment, remote DB writes or live billing.
 * Always tests a committed SHA in an isolated, credential-free git worktree. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LOCAL_STAGES = Object.freeze([
  { id: 'dependencies', command: 'npm', args: ['ci', '--no-fund'], timeoutMs: 900_000 },
  { id: 'browsers', command: 'node', args: ['node_modules/@playwright/test/cli.js', 'install', 'chromium', 'firefox', 'webkit'], timeoutMs: 900_000 },
  { id: 'release-certificate', command: 'node', args: ['scripts/certify-release.mjs'], timeoutMs: 2_700_000 },
  { id: 'database', command: 'npm', args: ['run', 'test:database'], timeoutMs: 1_200_000 },
  { id: 'prisma-positions', command: 'npm', args: ['run', 'test:prisma-positions'], timeoutMs: 600_000 },
  { id: 'prisma-evolution', command: 'npm', args: ['run', 'test:prisma-f4'], timeoutMs: 600_000 },
  { id: 'growth-suite', command: 'npm', args: ['run', 'test:growth-suite'], timeoutMs: 600_000 },
  { id: 'enterprise-academy', command: 'npm', args: ['run', 'test:review:database'], timeoutMs: 900_000 },
  { id: 'portal-contracts', command: 'npm', args: ['run', 'test:portal'], timeoutMs: 600_000 },
  { id: 'mobile-visual-contracts', command: 'npm', args: ['run', 'test:visual:fullhd'], timeoutMs: 600_000 },
  { id: 'backup-contracts', command: 'npm', args: ['run', 'test:backups'], timeoutMs: 300_000 },
]);

// Allow only OS process requirements. Never inherit credentials or deployment flags.
export function sanitizedEnvironment(source = process.env) {
  const keys = new Set(['PATH','PATHEXT','SYSTEMROOT','WINDIR','COMSPEC','TEMP','TMP',
    'HOME','USERPROFILE','HOMEDRIVE','HOMEPATH','APPDATA','LOCALAPPDATA',
    'PROGRAMFILES','PROGRAMFILES(X86)','PROGRAMW6432','PROCESSOR_ARCHITECTURE',
    'NUMBER_OF_PROCESSORS','PLAYWRIGHT_BROWSERS_PATH','HTTP_PROXY','HTTPS_PROXY','NO_PROXY']);
  const safe = Object.fromEntries(Object.entries(source).filter(([key]) => keys.has(key.toUpperCase())));
  return { ...safe, CI:'1', NEXT_TELEMETRY_DISABLED:'1', GARCILOGA_BUILD_CPUS:'2',
    CODEZERO_ENVIRONMENT:'sandbox', CODEZERO_WORKSPACE_SANDBOX:'1',
    GIT_TERMINAL_PROMPT:'0', npm_config_update_notifier:'false' };
}
export function statusForProcess(result) {
  if (result.error?.code === 'ETIMEDOUT' || result.signal ||
      ['ENOENT','EACCES','EINVAL'].includes(result.error?.code)) return 'BLOCKED';
  return result.status === 0 ? 'PASS' : 'FAIL';
}
function git(cwd,...args) {
  const r=spawnSync('git',args,{cwd,encoding:'utf8',timeout:60_000});
  if(r.status!==0) throw Error('Git '+args.join(' ')+': '+(r.stderr||r.error?.message||'failed').slice(0,300));
  return r.stdout.trim();
}
function npmCommand(args) {
  // Windows npm.cmd cannot always be spawned directly. All args are fixed internally.
  return process.platform==='win32'
    ? {exe:process.env.ComSpec||'cmd.exe',args:['/d','/s','/c','npm '+args.join(' ')]}
    : {exe:'npm',args};
}
function execute(stage,cwd,env,logPath) {
  const cmd=stage.command==='npm'?npmCommand(stage.args):{exe:process.execPath,args:stage.args};
  const fd=openSync(logPath,'w',0o600);
  try {
    const start=Date.now();
    const r=spawnSync(cmd.exe,cmd.args,{cwd,env,stdio:['ignore',fd,fd],
      timeout:stage.timeoutMs,windowsHide:true});
    return {id:stage.id,status:statusForProcess(r),exitCode:r.status,signal:r.signal??null,
      errorCode:r.error?.code??null,durationMs:Date.now()-start,log:stage.id+'.log'};
  } finally {closeSync(fd);}
}
function write(path,value) {
  writeFileSync(path,JSON.stringify(value,null,2)+'\n',{mode:0o600});
}
export function summarize(rows) {
  return {passed:rows.filter(r=>r.status==='PASS').length,
    failed:rows.filter(r=>r.status==='FAIL').length,
    blocked:rows.filter(r=>r.status==='BLOCKED').length,
    skipped:rows.filter(r=>r.status==='SKIPPED').length,
    result:rows.some(r=>r.status==='FAIL')?'FAIL':rows.some(r=>r.status!=='PASS')?'BLOCKED':'PASS'};
}
async function main() {
  if(process.argv.slice(2).some(arg=>!['--quick','--help'].includes(arg))){
    console.error('Usage: PowerShell -File scripts/e2e-local-master.ps1 [-Quick]');
    process.exitCode=2;return;
  }
  if(process.argv.includes('--help')) {
    console.log('Local committed SHA test: PowerShell -File scripts/e2e-local-master.ps1 [-Quick]');
    return;
  }
  const quick=process.argv.includes('--quick'),sha=git(root,'rev-parse','HEAD');
  const branch=git(root,'branch','--show-current');
  const dirty=Boolean(git(root,'status','--porcelain','--untracked-files=normal'));
  const timestamp=new Date().toISOString().replace(/[:.]/g,'-');
  const dir=resolve(root,'reports','local-e2e',timestamp+'-'+sha.slice(0,12));
  mkdirSync(dir,{recursive:true});
  const file=join(dir,'summary.json');
  const report={protocol:'garciloga-e2e-local-master-v1',startedAt:new Date().toISOString(),
    source:{sha,branch,originalCheckoutDirty:dirty,tested:'committed HEAD in detached isolated worktree'},
    operatingSystem:process.platform,node:process.version,mode:quick?'quick':'full',
    githubActionsUsed:false,productionModified:false,deployed:false,
    remoteCredentialsUsed:false,authenticatedQaCertified:false,
    physicalAndroidCertified:false,productionCertified:false,
    stages:[],summary:{result:'BLOCKED'},
    limitations:[
      'release:certify uses synthetic Auth/PostgREST personas, not hosted Supabase QA.',
      'Real Stripe TEST provider, authenticated tenant isolation and physical Android require separate acceptance.',
      'PASS locally never implies deployed or certified production.'
    ]};
  write(file,report);
  const checkout=join(tmpdir(),'garciloga-e2e-'+sha.slice(0,12)+'-'+Date.now());
  let attached=false;
  try {
    git(root,'worktree','add','--detach',checkout,sha);
    attached=true;
    const env=sanitizedEnvironment();
    const stages=quick?LOCAL_STAGES.filter(x=>['dependencies','browsers','release-certificate'].includes(x.id)):LOCAL_STAGES;
    let dependencies=false;
    for(const stage of stages) {
      if(!dependencies && stage.id!=='dependencies') {
        report.stages.push({id:stage.id,status:'BLOCKED',reason:'DEPENDENCIES_NOT_INSTALLED'});
        write(file,report);continue;
      }
      console.log('RUN '+stage.id);
      const result=execute(stage,checkout,env,join(dir,stage.id+'.log'));
      report.stages.push(result);
      if(stage.id==='dependencies'&&result.status==='PASS')dependencies=true;
      report.summary=summarize(report.stages);write(file,report);
      console.log(result.status+' '+stage.id);
    }
    const releaseDir=join(checkout,'reports','release');
    if(existsSync(releaseDir))cpSync(releaseDir,join(dir,'release'),{recursive:true});
    const releaseFile=join(dir,'release','certification.json');
    if(existsSync(releaseFile)){
      const cert=JSON.parse(readFileSync(releaseFile,'utf8'));
      report.releaseCertificate={localStatus:cert.localStatus,productionStatus:cert.productionStatus,
        blocked:cert.blocked,runStatus:cert.runStatus,source:cert.source};
    }
  }catch(error){
    report.infrastructureFailure=String(error?.message??error);
    report.stages.push({id:'local-checkout',status:'BLOCKED',reason:'WORKTREE_OR_EVIDENCE_FAILED'});
  }finally{
    if(attached){
      try{git(root,'worktree','remove','--force',checkout);}
      catch(error){report.cleanupWarning=String(error?.message??error);}
    }
    report.finishedAt=new Date().toISOString();
    report.summary=summarize(report.stages);write(file,report);
    console.log('Local QA '+report.summary.result+' — '+file);
    console.log('Sin GitHub Actions. Sin despliegue ni certificación de QA real/producción.');
    process.exitCode=report.summary.result==='PASS'?0:report.summary.result==='BLOCKED'?2:1;
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(error=>{console.error(error.message);process.exitCode=2;});
}
