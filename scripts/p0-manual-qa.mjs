#!/usr/bin/env node
/**
 * No GitHub Actions, npm install, network, Supabase or Stripe access.
 * Produces SHA-scoped, reproducible offline evidence; never certifies a release.
 * Usage: node scripts/p0-manual-qa.mjs > /tmp/p0-manual-evidence.json
 */
import {spawnSync} from 'node:child_process';
import {readdirSync,existsSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {manualGateStatus} from '../lib/p0/manual-gate-status.mjs';

const root=resolve(import.meta.dirname,'..');
const results=[];
const run=(cmd,args)=>spawnSync(cmd,args,{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
const git=(...args)=>{const r=run('git',args);return r.status===0?r.stdout.trim():null;};
const sha=git('rev-parse','HEAD'),branch=git('branch','--show-current');
const testPaths=existsSync(join(root,'tests'))
 ?readdirSync(join(root,'tests')).filter(f=>/^p0-.*\.test\.mjs$/.test(f)).sort().map(f=>'tests/'+f):[];
const mandatory=['p0-commercial-policy.test.mjs','p0-discount-authoring.test.mjs',
 'p0-stripe-upgrade-quote.test.mjs','p0-prisma-starter-view.test.mjs',
 'p0-assigned-position-access.test.mjs','p0-learning-reviewer-access.test.mjs',
 'p0-discount-reservation-sql.test.mjs','p0-position-sql-guard.test.mjs',
 'p0-review-route-guards.test.mjs','p0-mixed-route-guards.test.mjs',
 'p0-advanced-route-guards.test.mjs','p0-stripe-test-coupon.test.mjs',
 'p0-stripe-coupon-route-guards.test.mjs','p0-manual-gate-status.test.mjs',
 'p0-strict-timestamp.test.mjs','p0-disposable-postgres-target.test.mjs',
 'p0-postgres-concurrency-contract.test.mjs','p0-docker-concurrency-contract.test.mjs',
 'p0-readiness-windows-npm.test.mjs'];
const missing=mandatory.filter(n=>!testPaths.includes('tests/'+n));
if(missing.length)results.push({gate:'Required P0 tests present',status:'BLOCKED',missing});
else results.push({gate:'Required P0 tests present',status:'PASS',count:testPaths.length});
if(testPaths.length){
 const r=run('node',['--test',...testPaths]);
 results.push({gate:'P0 Node unit/static',status:r.error?'BLOCKED':r.status===0?'PASS':'FAIL',
  exitCode:r.status,summary:(r.stdout||'').slice(-1400),stderr:(r.stderr||'').slice(-500)});
}else results.push({gate:'P0 Node unit/static',status:'BLOCKED',reason:'No P0 tests present'});
const checked=[];
for(const folder of ['lib/p0','scripts']){
 const dir=join(root,folder);
 if(!existsSync(dir))continue;
 for(const file of readdirSync(dir).filter(f=>f.endsWith('.mjs')&&(folder==='lib/p0'||f.startsWith('p0-')))){
  const name=folder+'/'+file;
  const r=run('node',['--check',name]);
  checked.push({file:name,pass:r.status===0});
 }
}
results.push({gate:'P0 JavaScript syntax',status:checked.length===0?'BLOCKED':checked.every(x=>x.pass)?'PASS':'FAIL',
 files:checked.length,invalid:checked.filter(x=>!x.pass).map(x=>x.file)});
const drafts=['p0_commercial_tickets.DRAFT.sql','p0_position_assignment_guard.DRAFT.sql',
 'p0_discount_checkout_reservations.DRAFT.sql'];
const existing=drafts.filter(f=>existsSync(join(root,'supabase/local_qa_drafts',f)));
const draftSafety=existing.length===drafts.length&&existing.every(f=>{
 const sql=readFileSync(join(root,'supabase/local_qa_drafts',f),'utf8');
 return /DRAFT ONLY/i.test(sql)&&/^\s*begin;/im.test(sql)&&/^\s*commit;/im.test(sql);
});
results.push({gate:'All SQL changes confined to local QA drafts',status:existing.length!==drafts.length?'BLOCKED':draftSafety?'PASS':'FAIL',
 missing:drafts.filter(f=>!existing.includes(f)),note:'Does not validate SQL execution'});
const dirty=git('status','--porcelain');
results.push({gate:'Exact checkout SHA and clean tree',status:sha&&branch&&dirty!==null&&dirty.length===0?'PASS':'BLOCKED',
 sha,branch,dirty:dirty?dirty.slice(0,300):null});
const diff=git('diff','--name-only','main...HEAD');
const protectedChanges=diff===null?[]:diff.split('\n').filter(p=>
 p.startsWith('supabase/migrations/')||p==='app/api/stripe/checkout/route.ts'||
 p==='app/api/stripe/webhook/route.ts'||p.startsWith('app/api/stripe/webhooks/'));
results.push({gate:'No production Stripe or migration changes',status:diff===null?'BLOCKED':protectedChanges.length?'FAIL':'PASS',
 protectedChanges});
const unresolved=['Disposable PostgreSQL execution and RLS',
 'Real 20-client PostgreSQL reservation contention on a disposable local cluster',
 'TypeScript/build with full checkout dependencies',
 'Stripe Test payment and webhook reconciliation','Prisma #262 server-only entitlement integration',
 'Desktop and Android end-to-end QA','GitHub CI/Security/Release exact-SHA certification'];
const {summary,exitCode,arrivalEligible}=manualGateStatus(results,unresolved);
process.stdout.write(JSON.stringify({protocol:'garciloga-p0-manual-qa-v1',sha,branch,
 timestamp:new Date().toISOString(),mode:'offline-no-actions',results,unresolved,
 summary,arrivalEligible},null,2)+'\n');
process.exitCode=exitCode;
