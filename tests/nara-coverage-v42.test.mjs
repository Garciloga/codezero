import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareUpdatedCoverage} from '../scripts/lib/nara-coverage-v42.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../docs/nara/'+f,import.meta.url)));
const baseline=read('v41-integrated-executed.json'),index=read('v42-index-comparison.json'),r=compareUpdatedCoverage();
const checks=[['old baseline',JSON.stringify(r.old)===JSON.stringify({candidate:69,abstained:931,rejected:0})],['old candidate ids',JSON.stringify(r.oldIds)===JSON.stringify(baseline.bank.candidateIds)],['new partition',Object.values(r.current).reduce((a,b)=>a+b,0)===1000],['no lost candidates',r.lost.length===0],['no prior response changes',r.answerChanges.length===0],['zero structural rejects',r.rejected.length===0],['negative abstentions',r.negativeDiagnostics.passed===4],['historical 8 resolved',index.resolved.reduce((n,r)=>n+r.priorMissing,0)===8],['full index',index.rows.every(r=>r.total===r.exact_pairs&&r.total===r.fresh)],['live verification not claimed',index.liveHttpVerified===false]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
