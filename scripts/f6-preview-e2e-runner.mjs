#!/usr/bin/env node
// QA-only driver. Starts the just-built site on localhost, runs existing F6 browser QA,
// then closes the child process even on failures. Never touches production.
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const origin="http://127.0.0.1:3256";
const env={...process.env,GARCILOGA_PREVIEW_BASE_URL:origin,
  GARCILOGA_RUN_AXE:"1",GARCILOGA_RUN_VITALS:"1"};
const server=spawn("npm",["run","start","--","-p","3256"],{env,stdio:["ignore","ignore","inherit"]});
let ended=false;
server.once("exit",()=>{ended=true;});
const end=()=>{if(!ended)server.kill("SIGTERM");};
process.once("SIGTERM",end);
process.once("SIGINT",end);
try{
 let ready=false;
 for(let i=0;i<65;i++){
  if(ended)throw Error("QA test server terminated during startup");
  try{const res=await fetch(origin+"/garciloga",{signal:AbortSignal.timeout(1500)});
    if(res.status===200){ready=true;break;}}catch{}
  await sleep(700);
 }
 if(!ready)throw Error("F6 QA localhost unavailable");
 console.log("F6_E2E_LOCAL_SERVER_READY");
 const qa=spawn(process.execPath,["app/(public)/garciloga/qa/browser-smoke.mjs"],{env,stdio:"inherit"});
 const code=await new Promise((resolve,reject)=>{
  const stop=setTimeout(()=>{qa.kill("SIGTERM");reject(Error("Browser QA exceeded 480 seconds"));},480000);
  qa.once("error",e=>{clearTimeout(stop);reject(e);});
  qa.once("exit",exit=>{clearTimeout(stop);resolve(exit??1);});
 });
 console.log("F6_E2E_EXIT_CODE="+code);
 if(code!==0)process.exitCode=code;
}catch(error){console.error("F6_E2E_ERROR="+String(error.message||error).slice(0,180));process.exitCode=1;}
finally{end();}
