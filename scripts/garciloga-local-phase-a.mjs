#!/usr/bin/env node
/** Local-only Phase A. No credentials, writes, DB access, or external redirects. */
import { inspectDockerPorts } from './garciloga-local-port-audit.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const services = [
  ['AUTH_HEALTH','http://127.0.0.1:54321/auth/v1/health'],
  ['MAIL_LOCAL','http://127.0.0.1:54324/'],
  ['STUDIO_LOCAL','http://127.0.0.1:54323/']
];

export function localStudioRedirect(location, initial) {
  try {
    if (!location) return null;
    const u=new URL(location,initial);
    if(u.origin!=='http://127.0.0.1:54323' || !u.pathname.startsWith('/project/') ||
       u.username || u.password || u.search || u.hash) return null;
    return u.href;
  } catch { return null; }
}
export async function probeLocalServices(get,timeout=5000) {
  if(typeof get!=='function' || !Number.isInteger(timeout) || timeout<100 || timeout>30000)
    throw Error('INVALID_PROBE');
  const checks=[];
  for(const [id,url] of services) {
    try {
      const req={method:'GET',redirect:'manual',cache:'no-store',credentials:'omit',
        signal:AbortSignal.timeout(timeout)};
      let response=await get(url,req);
      if(id==='STUDIO_LOCAL' && [301,302,307,308].includes(response.status)){
        const next=localStudioRedirect(response.headers?.get?.('location'),url);
        if(!next){checks.push({id,status:response.status,pass:false,code:'UNSAFE_REDIRECT'});continue;}
        response=await get(next,req);
      }
      checks.push({id,status:response.status,pass:response.status===200,
        code:response.status===200?'LOCAL_SERVICE_RESPONDED':'LOCAL_SERVICE_NOT_READY'});
    }catch{checks.push({id,status:null,pass:false,code:'LOCAL_SERVICE_UNREACHABLE'});}
  }
  return checks;
}
export function phaseAReport(ports,checks){
  const portSafe=ports?.safe_local_bindings===true;
  return {kind:'GARCILOGA_LOCAL_PHASE_A_TRANSPORT_ONLY',
    local_port_bindings_safe:portSafe,inspected_containers:ports?.inspected_containers??0,
    published_bindings:ports?.published_bindings??0,checks,
    phase_a_transport_pass:portSafe && checks.length===3 && checks.every(x=>x.pass),
    blocked_gates:['LOCAL_MVP_SCHEMA_MISSING_15_CHECKS','VECTOR_HEALTH_UNVERIFIED'],
    account_flows_certified:false,e2e_certified:false,production_approved:false};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length!==3 || process.argv[2]!=='--run' || process.env.NODE_USE_ENV_PROXY==='1'){
    console.log(JSON.stringify({phase_a_transport_pass:false,error_codes:['EXPLICIT_RUN_AND_NO_PROXY_REQUIRED'],
      e2e_certified:false,production_approved:false}));process.exitCode=2;
  }else{
    try{
      const ports=inspectDockerPorts();
      const checks=ports.safe_local_bindings?await probeLocalServices(fetch):[];
      const report=phaseAReport(ports,checks);
      console.log(JSON.stringify(report,null,2));
      if(!report.phase_a_transport_pass)process.exitCode=2;
    }catch{
      console.log(JSON.stringify({phase_a_transport_pass:false,error_codes:['LOCAL_DIAGNOSTIC_FAILED'],
        e2e_certified:false,production_approved:false}));process.exitCode=2;
    }
  }
}
