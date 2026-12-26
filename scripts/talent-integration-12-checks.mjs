// Runs delivered suites on the composed checkout. Local fixtures never certify hosted QA.
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const browser=process.argv.includes('--browser');
const suites=browser ? [
 ['12-composed-browser','scripts/talent-integration-12/browser-check.mjs'],
 ['02-browser','scripts/talent-02/browser-check.mjs'],
 ['04-browser','scripts/talent-candidate-browser-check.mjs'],
 ['05-browser','scripts/talent-05/browser-check.mjs'],
 ['06-browser','scripts/talent-simulations-browser.mjs'],
 ['07-browser','scripts/talent-07/browser-check.mjs'],
 ['09-browser','scripts/talent-09/browser-check.mjs'],
] : [
 ['01-contract','tests/talent-core-contract.test.mjs'],
 ['01-db','scripts/talent-foundation-db-check.mjs'],
 ['12-security','tests/talent-integration-12/security.test.mjs'],
 ['12-journey','tests/talent-integration-12/journey.test.mjs'],
 ['12-http','tests/talent-integration-12/http.test.mjs'],
 ['02-domain','tests/talent-operations.test.mjs'],
 ['02-http','tests/talent-operations-http.test.mjs'],
 ['02-db','scripts/talent-02/db-check.mjs'],
 ['03-domain','tests/talent-network.test.mjs'],
 ['04-domain','tests/talent-candidate.test.mjs'],
 ['04-session','tests/talent-candidate-session.test.mjs'],
 ['04-db','scripts/talent-candidate-db-check.mjs'],
 ['05-domain','tests/talent-05-assessment.test.mjs'],
 ['05-flow','tests/talent-05-flow.mjs'],
 ['05-db','scripts/talent-05/db-check.mjs'],
 ['06-domain','tests/talent-simulations.test.mjs'],
 ['06-http','tests/talent-simulations-http.test.mjs'],
 ['07-domain','tests/talent-07/domain.test.mjs'],
 ['07-http','tests/talent-07/http.mjs'],
 ['07-db','scripts/talent-07/db-check.mjs'],
 ['08-domain','tests/talent-finance.test.mjs'],
 ['08-webhook','tests/talent-finance-webhook.test.mjs'],
 ['08-db','scripts/talent-finance-db-check.mjs'],
 ['09-domain-http','tests/talent-intelligence.test.mjs'],
 ['09-db','scripts/talent-09/db-check.mjs'],
 ['10-domain','tests/talent-development.test.mjs'],
 ['10-db','scripts/talent-development-db-check.mjs'],
 ['11-domain','tests/talent-commercial.test.mjs'],
];
const root='reports/talent-integration-12/'+(browser?'browser':'local');
mkdirSync(root,{recursive:true});
const sha=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).stdout.trim();
const results=[];
for(const [id,path] of suites){
 const start=new Date().toISOString();
 const p=spawnSync(process.execPath,['--experimental-strip-types',path],{
  encoding:'utf8',timeout:240000,maxBuffer:16*1024*1024,
  env:{...process.env,TALENT_ESBUILD_PATH:resolve('node_modules/esbuild/lib/main.js')},
 });
 const artifact=root+'/'+id+'.log';
 writeFileSync(artifact,(p.stdout??'')+(p.stderr??'')+(p.error?'\n'+p.error:''));
 const result={id,command:'node --experimental-strip-types '+path,startedAt:start,finishedAt:new Date().toISOString(),
  sha,status:p.status===0&&!p.error?'PASS':'FAIL',exitCode:p.status,artifact};
 results.push(result);writeFileSync(root+'/results.json',JSON.stringify({scope:'local-fixtures-only',certified:false,results},null,2)+'\n');
 console.log(result.status+' '+id+' ('+artifact+')');
}
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
