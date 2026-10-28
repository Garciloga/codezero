#!/usr/bin/env node
/**
 * Offline Detroid candidate gate. Read-only against Git and remote services.
 * No deploy, migration, Supabase write or workflow dispatch.
 * Default: scoped Node tests. --full additionally runs tsc and a LOCAL build.
 * NEVER treat this script alone as evidence of browser, JWT/RLS or database QA.
 */
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const BRANCH='feat/detroid-chat-06-integracion';
const tests=[
 ...readdirSync(new URL('../tests/',import.meta.url)).filter(name=>/^detroid-.*\.test\.mjs$/.test(name)).map(name=>'tests/'+name),
 ...readdirSync(new URL('../app/components/detroid/experience/',import.meta.url)).filter(name=>name.endsWith('.test.mjs')).map(name=>'app/components/detroid/experience/'+name),
 'tests/competency-matrix.test.mjs',
].sort();
const args=new Set(process.argv.slice(2));
if([...args].some(arg=>!['--full','--help'].includes(arg))){
 console.error('Usage: node scripts/detroid-integration-qa.mjs [--full]');
 process.exit(2);
}
if(args.has('--help')){
 console.log('Run all Detroid and experience test files plus competency-matrix in the local integration checkout. --full also runs npm run typecheck and npm run build. No deploy. Artifacts go to OS temp.');
 process.exit(0);
}
function git(...params){
 const r=spawnSync('git',params,{encoding:'utf8',timeout:10_000});
 return r.status===0?r.stdout.trim():null;
}
const root=git('rev-parse','--show-toplevel');
const branch=git('branch','--show-current');
const sha=git('rev-parse','HEAD');
if(!root||branch!==BRANCH||!sha){
 console.error('BLOCKED: must run in an actual local checkout on '+BRANCH+'. Branch: '+(branch??'unknown'));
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
  env:{...process.env,NODE_ENV:label==='build'?'production':'test',CODEZERO_DETROID:'0'}});
 const log=(run.stdout??'')+(run.stderr??'');
 writeFileSync(join(dir,label+'.log'),log);
 const infrastructureErrors=new Set(['ENOENT','EPERM','EACCES','ETIMEDOUT']);
 const status=run.error&&infrastructureErrors.has(run.error.code)?'BLOCKED':run.status===0?'PASS':'FAIL';
 const result={label,status,exitCode:run.status,signal:run.signal??null,error:run.error?.message??null,durationMs:Date.now()-start};
 results.push(result);
 console.log(label+': '+status+' ('+result.durationMs+'ms); '+join(dir,label+'.log'));
 return status==='PASS';
}
const ok=execute('detroid-tests',process.execPath,['--experimental-strip-types','--test',...tests],600_000);
if(args.has('--full')&&ok){
 if(execute('typecheck','npm',['run','typecheck'],300_000)){
  execute('build','npm',['run','build'],600_000);
 }
}
const output={branch,sha,localOnly:true,prCertified:false,remoteRlsTested:false,browserTested:false,
 worktreeDirty:!!git('status','--porcelain'),
 fullRequested:args.has('--full'),testFiles:tests.length,results,artifactDirectory:dir};
writeFileSync(join(dir,'summary.json'),JSON.stringify(output,null,2)+'\n');
console.log('SHA '+sha+' | Evidence: '+join(dir,'summary.json'));
process.exit(results.every(r=>r.status==='PASS')?0:1);
