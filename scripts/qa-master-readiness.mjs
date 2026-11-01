#!/usr/bin/env node
/**
 * QA Master readiness attestation. This is a self-running, read-only
 * readiness snapshot for EVERY QA branch build, not a certification claim.
 * Does not read credentials, call production, create users or trigger browser.
 */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QA_PROJECT_REF,QA_MODULES} from '../lib/qa-master/catalog.mjs';
const e=process.env,root=fileURLToPath(new URL('../',import.meta.url));
const checked=[];
const add=(id,pass,reason)=>checked.push({id,status:pass?'CONFIGURED':'BLOCKED',reason});
const qaBranch=e.VERCEL_ENV==='preview'&&
 e.VERCEL_GIT_COMMIT_REF==='feat/nara-qa-master-modular-certification-20261031'&&
 e.CODEZERO_ENVIRONMENT==='sandbox'&&
 e.CODEZERO_SANDBOX_PROJECT_REF===QA_PROJECT_REF&&
 e.NEXT_PUBLIC_SUPABASE_URL==='https://'+QA_PROJECT_REF+'.supabase.co';
add('isolated-qa-environment',qaBranch,'QA_BRANCH_AND_PROJECT_REQUIRED');
add('server-attestation-flag',qaBranch&&e.GARCILOGA_QA_MASTER_ATTEST==='1','ATTESTATION_GUARD_REQUIRED');
add('backend-auth-smoke',qaBranch&&e.GARCILOGA_QA_MASTER_AUTH_SMOKE==='1','AUTH_SMOKE_NOT_ENABLED');
add('support-smoke',qaBranch&&e.GARCILOGA_QA_SUPPORT_SMOKE==='1','SUPPORT_SMOKE_NOT_ENABLED');
add('browser-image-config',qaBranch&&
 /^nara-qa-browser:[a-z0-9][a-z0-9._-]{2,62}$/.test(e.GARCILOGA_QA_BROWSER_IMAGE??''),
 'PREBUILT_IMAGE_NOT_PUBLISHED_OR_CONFIGURED');
add('browser-run-opt-in',qaBranch&&e.GARCILOGA_QA_BROWSER_E2E==='1','REAL_BROWSER_NOT_ENABLED');
add('temporary-fixture-broker',qaBranch&&
 e.GARCILOGA_QA_AUTONOMOUS_FIXTURES==='1',
 'QA_FIXTURE_BROKER_NOT_ENABLED');
const report={
 schemaVersion:1,system:'Nara QA Master',
 kind:'readiness-not-certification',environment:'QA_ONLY',
 sha:/^[a-f0-9]{40}$/i.test(e.VERCEL_GIT_COMMIT_SHA??'')?e.VERCEL_GIT_COMMIT_SHA:null,
 generatedAt:new Date().toISOString(),
 modulesCatalogued:QA_MODULES.length,
 browserE2ECertified:false,productionAuthorized:false,
 status:checked.every(c=>c.status==='CONFIGURED')?'CONFIGURED_NOT_VERIFIED':'BLOCKED',
 checks:checked
};
const dir=resolve(root,'reports/qa-master');
mkdirSync(dir,{recursive:true});
writeFileSync(resolve(dir,'readiness.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log('NARA_QA_READINESS '+report.status+' · source='+(report.sha??'unknown').slice(0,12)+
 ' · configured='+checked.filter(x=>x.status==='CONFIGURED').length+'/'+checked.length+
 ' · blocked='+checked.filter(x=>x.status==='BLOCKED').map(x=>x.id).join(',')+
 ' · modules_catalogued='+QA_MODULES.length);
