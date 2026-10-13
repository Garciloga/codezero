import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { probeLocalServices, localStudioRedirect, phaseAReport } from '../scripts/garciloga-local-phase-a.mjs';

const ok={status:200,headers:{get:()=>null}};
const goodPorts={safe_local_bindings:true,inspected_containers:12,published_bindings:14};

test('three service probes pass without credentials, bodies or writes',async()=>{
  const seen=[];
  const checks=await probeLocalServices(async (url,options)=>{
    seen.push({url,options}); return ok;
  });
  assert.equal(seen.length,3);
  assert.ok(seen.every(x=>x.url.startsWith('http://127.0.0.1:') &&
    x.options.method==='GET' && x.options.redirect==='manual' &&
    x.options.credentials==='omit'));
  assert.equal(checks.filter(x=>x.pass).length,3);
  assert.equal(phaseAReport(goodPorts,checks).phase_a_transport_pass,true);
  assert.equal(phaseAReport(goodPorts,checks).e2e_certified,false);
});

test('studio redirect is followed once only within the same loopback origin',async()=>{
  const seen=[];
  const checks=await probeLocalServices(async (url)=>{
    seen.push(url);
    return url==='http://127.0.0.1:54323/'?
      {status:307,headers:{get:()=>'/project/default'}}:ok;
  });
  assert.deepEqual(seen.slice(-2),['http://127.0.0.1:54323/','http://127.0.0.1:54323/project/default']);
  assert.equal(checks[2].pass,true);
  assert.equal(localStudioRedirect('https://other.example/path','http://127.0.0.1:54323/'),null);
  assert.equal(localStudioRedirect('http://127.0.0.1:54324/project/default','http://127.0.0.1:54323/'),null);
  assert.equal(localStudioRedirect('/project/default?token=secret','http://127.0.0.1:54323/'),null);
});

test('unsafe redirect is never fetched and fails safely',async()=>{
  let calls=0;
  const checks=await probeLocalServices(async url=>{
    calls++;
    if(url==='http://127.0.0.1:54323/')
      return {status:307,headers:{get:()=> 'https://supabase.com/'}};
    return ok;
  });
  assert.equal(calls,3);
  assert.equal(checks[2].code,'UNSAFE_REDIRECT');
  assert.equal(phaseAReport(goodPorts,checks).phase_a_transport_pass,false);
});

test('missing stack and failed HTTP never count as authentication E2E',async()=>{
  const checks=await probeLocalServices(async()=> { throw new Error('secret-bearing failure'); });
  assert.ok(checks.every(c=>c.code==='LOCAL_SERVICE_UNREACHABLE'));
  const report=phaseAReport({safe_local_bindings:false},checks);
  assert.equal(report.phase_a_transport_pass,false);
  assert.equal(report.account_flows_certified,false);
  assert.equal(report.production_approved,false);
});

test('CLI without explicit --run is fail closed and never accesses services',()=>{
  const p=fileURLToPath(new URL('../scripts/garciloga-local-phase-a.mjs',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[p],{encoding:'utf8'}),(err)=>{
    const data=JSON.parse(err.stdout);
    assert.equal(data.phase_a_transport_pass,false);
    assert.equal(data.e2e_certified,false);
    return err.status===2;
  });
});
