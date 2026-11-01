#!/usr/bin/env node
/**
 * Repeatable QA-only unit/contract matrix for every registered module.
 * Actual per-file execution (not presumed PASS from catalog entries).
 * No secrets, DB service credentials, production access or browser fixtures.
 */
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QA_MODULES,QA_PROJECT_REF} from '../lib/qa-master/catalog.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),e=process.env;
const enabled=e.VERCEL_ENV==='preview'&&
 e.VERCEL_GIT_COMMIT_REF==='feat/nara-qa-master-modular-certification-20261031'&&
 e.CODEZERO_ENVIRONMENT==='sandbox'&&
 e.CODEZERO_SANDBOX_PROJECT_REF===QA_PROJECT_REF;
if(!enabled){
 console.log('NARA_QA_CONTRACT_MATRIX SKIPPED · isolated QA branch required');
 process.exit(0);
}
const safeEnv={
 PATH:e.PATH??'',HOME:e.HOME??'/tmp',TMPDIR:e.TMPDIR??'/tmp',
 CI:'1',NODE_ENV:'test',
 NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:5495',
 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',
 SUPABASE_SECRET_KEY:'validation-placeholder',
 NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3295',
 CODEZERO_ENVIRONMENT:'sandbox'
};
const safeFiles=[...new Set(QA_MODULES.flatMap(m=>m.unit))].sort();
const outcomes=new Map();
for(const file of safeFiles){
 if(!/^tests\/[a-z0-9-]+\.test\.mjs$/.test(file)){
  outcomes.set(file,'BLOCKED');continue;
 }
 const proc=spawnSync(process.execPath,['--experimental-strip-types','--test',file],{
  cwd:root,env:safeEnv,timeout:60000,encoding:'utf8',maxBuffer:65536,stdio:'ignore'
 });
 outcomes.set(file,proc.error?.code==='ETIMEDOUT'?'BLOCKED':proc.status===0?'PASS':'FAIL');
}
const modules=QA_MODULES.map(m=>{
 const checks=m.unit.map(file=>({file,status:outcomes.get(file)??'BLOCKED'}));
 const status=checks.some(x=>x.status==='FAIL')?'FAIL':
  checks.some(x=>x.status==='BLOCKED')?'BLOCKED':'PASS';
 return {id:m.id,unitStatus:status,checks,browserCertified:false};
});
const totals={
 pass:modules.filter(x=>x.unitStatus==='PASS').length,
 fail:modules.filter(x=>x.unitStatus==='FAIL').length,
 blocked:modules.filter(x=>x.unitStatus==='BLOCKED').length
};
const summary={
 schemaVersion:1,kind:'qa-module-contracts-not-e2e',
 sourceSha:/^[a-f0-9]{40}$/i.test(e.VERCEL_GIT_COMMIT_SHA??'')?e.VERCEL_GIT_COMMIT_SHA:null,
 generatedAt:new Date().toISOString(),totalModules:modules.length,
 distinctTestFiles:safeFiles.length,totals,modules,
 browserE2ECertified:false,productionAuthorized:false
};
const dir=resolve(root,'reports/qa-master');mkdirSync(dir,{recursive:true});
writeFileSync(resolve(dir,'contract-matrix.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});
console.log('NARA_QA_CONTRACT_MATRIX '+(totals.fail?'FAIL':totals.blocked?'BLOCKED':'PASS')+
 ' · modules='+modules.length+' · unit_pass='+totals.pass+
 ' · unit_fail='+totals.fail+' · unit_blocked='+totals.blocked+
 ' · distinct_tests='+safeFiles.length+
 ' · E2E=NOT_CERTIFIED');
if(e.GARCILOGA_QA_CONTRACTS_STRICT==='1'&&(totals.fail||totals.blocked))process.exitCode=2;
