#!/usr/bin/env node
/**
 * Exactly one browser execution engine per QA build.
 * Remote auto opt-in replaces (never supplements) local Playwright prebuild.
 */
import {spawnSync} from 'node:child_process';
const remote=process.env.GARCILOGA_QA_BROWSER_AUTORUN==='1';
const script=remote?'scripts/qa-master-autonomous-browser.mjs':'scripts/qa-master-browser-smoke.mjs';
const r=spawnSync(process.execPath,[script],{
 stdio:'inherit',timeout:remote?750000:300000,env:process.env
});
if(r.status!==0){
 console.error('NARA_QA_BROWSER_DISPATCH '+(r.error?.code==='ETIMEDOUT'?'BLOCKED · TIMEOUT':'FAIL · ENGINE_DID_NOT_PASS'));
 process.exitCode=2;
}
