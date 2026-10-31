#!/usr/bin/env node
/**
 * QA-only server-to-server OIDC check; no customer data or credential logging.
 * Never send QA fixture secrets or user passwords before this trust check.
 */
import {validatedQAPreview,verifyServerAttestation} from '../lib/qa-master/target.mjs';
import {QA_URL,QA_REF} from '../lib/qa-master/provision.mjs';
const e=process.env;
const oneTime=process.argv.length===3&&process.argv[2]==='--qa-once';
if(!oneTime&&e.GARCILOGA_QA_BROWSER_OIDC_PREFLIGHT!=='1'){
 console.log('NARA_QA_OIDC_PREFLIGHT SKIPPED · explicit opt-in required');
 process.exit(0);
}
const sha=e.GARCILOGA_QA_BROWSER_TARGET_SHA;
const target=validatedQAPreview({
 GARCILOGA_QA_BASE_URL:e.GARCILOGA_QA_BROWSER_TARGET_URL,
 GARCILOGA_QA_APPROVED_HOST:e.GARCILOGA_QA_BROWSER_TARGET_HOST,
 GARCILOGA_QA_PROJECT_REF:e.CODEZERO_SANDBOX_PROJECT_REF,
 GARCILOGA_QA_DEPLOYMENT_ID:e.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID,
 GARCILOGA_QA_DEPLOYMENT_SHA:sha,
 GARCILOGA_QA_ENV_CONFIRMED:'1'
},{sha,clean:true});
const guarded=e.VERCEL_ENV==='preview'&&
 e.VERCEL_GIT_COMMIT_REF==='feat/nara-qa-master-modular-certification-20261031'&&
 e.CODEZERO_ENVIRONMENT==='sandbox'&&
 e.NEXT_PUBLIC_SUPABASE_URL===QA_URL&&
 e.CODEZERO_SANDBOX_PROJECT_REF===QA_REF&&
 e.GARCILOGA_QA_MASTER_ATTEST==='1'&&
 /^[a-f0-9]{40}$/i.test(e.VERCEL_GIT_COMMIT_SHA??'')&&
 /^[a-f0-9]{40}$/i.test(sha??'')&&sha!==e.VERCEL_GIT_COMMIT_SHA&&
 target&&e.VERCEL_OIDC_TOKEN?.length>80;
if(!guarded){
 console.error('NARA_QA_OIDC_PREFLIGHT BLOCKED · BRANCH_OR_TARGET_GUARD');process.exit(2);
}
const ok=await verifyServerAttestation(target,sha,{oidcToken:e.VERCEL_OIDC_TOKEN});
console.log('NARA_QA_OIDC_PREFLIGHT '+(ok?'PASS · VERIFIED_SELF_PROJECT_OIDC_ATTESTATION':'BLOCKED · PREVIEW_OIDC_ACCESS_UNAVAILABLE')+
 ' · target='+sha.slice(0,12));
if(!ok)process.exitCode=2;
