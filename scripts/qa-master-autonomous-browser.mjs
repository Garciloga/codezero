#!/usr/bin/env node
/**
 * Automatic QA Preview browser gate.
 * The first run after publishing a prebuilt VCR image can opt in using the
 * exact QA branch's environment only. Never runs on production or main.
 */
import {spawnSync} from 'node:child_process';
const e=process.env;
if(e.GARCILOGA_QA_BROWSER_AUTORUN!=='1'){
 console.log('NARA_QA_AUTONOMOUS_BROWSER SKIPPED · QA-only opt-in disabled');
 process.exit(0);
}
const branch='feat/nara-qa-master-modular-certification-20261031';
const guarded=e.VERCEL_ENV==='preview'&&e.VERCEL_GIT_COMMIT_REF===branch&&
 e.CODEZERO_ENVIRONMENT==='sandbox'&&
 e.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'&&
 e.NEXT_PUBLIC_SUPABASE_URL==='https://lfbviwinvgcydgcpfezp.supabase.co'&&
 e.GARCILOGA_QA_MASTER_ATTEST==='1'&&
 e.GARCILOGA_QA_BROWSER_E2E==='1'&&
 e.GARCILOGA_QA_AUTONOMOUS_FIXTURES==='1'&&
 /^nara-qa-browser:[a-z0-9][a-z0-9._-]{2,62}$/.test(e.GARCILOGA_QA_BROWSER_IMAGE??'')&&
 /^[0-9a-f]{40}$/i.test(e.GARCILOGA_QA_BROWSER_TARGET_SHA??'')&&
 e.GARCILOGA_QA_BROWSER_TARGET_SHA!==e.VERCEL_GIT_COMMIT_SHA&&
 e.VERCEL_OIDC_TOKEN?.length>80&&
 e.GARCILOGA_QA_FIXTURE_AGENT_KEY?.length>=48;
if(!guarded){
 console.error('NARA_QA_AUTONOMOUS_BROWSER BLOCKED · QA_PREVIEW_GUARDS_OR_IMAGE_NOT_READY');
 process.exit(2);
}
const result=spawnSync(process.execPath,['scripts/qa-master-remote-sandbox.mjs','--qa-once'],{
 stdio:'inherit',timeout:720000,
 env:e
});
if(result.status!==0){
 console.error('NARA_QA_AUTONOMOUS_BROWSER '+(result.error?.code==='ETIMEDOUT'?'BLOCKED · TIMEOUT':'FAIL · REMOTE_BROWSER_NOT_PASSED'));
 process.exit(2);
}
console.log('NARA_QA_AUTONOMOUS_BROWSER PASS · independently verified browser evidence required');
