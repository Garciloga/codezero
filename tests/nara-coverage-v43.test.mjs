import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareExpandedCoverage} from '../scripts/lib/nara-coverage-v43.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../docs/nara/'+f,import.meta.url))),baseline=read('v42-coverage-executed.json'),batch=read('v43-editorial-candidates.json'),base=read('v13-editorial-paraphrases.json'),special=read('v16-specialized-aliases.json'),index=read('v42-index-comparison.json'),r=compareExpandedCoverage();
const sorted=a=>[...a].sort((x,y)=>x-y);
const checks=[['prior counts',JSON.stringify(r.old)===JSON.stringify(baseline.current)],['prior IDs',JSON.stringify(r.oldIds)===JSON.stringify(baseline.candidateIds)],['partition',Object.values(r.current).reduce((a,b)=>a+b,0)===1000],['no losses',r.lost.length===0],['no changed prior answer',r.answerChanges.length===0],['no rejects',r.rejected.length===0],['negatives',r.negativeDiagnostics.passed===4],['all additions accounted',JSON.stringify(sorted(r.added))===JSON.stringify(sorted(batch.entries.map(e=>e.id)))],['positive gain',r.added.length===33&&r.current.candidate===102],['max aliases',base.entries.length+special.entries.length+batch.entries.length<=100],['guarded case remains absent',!r.candidateIds.includes(264)],['source snapshot full',index.rows.every(x=>x.total===x.exact_pairs)],['no independent certification claim',r.independentCertified===0&&batch.independentCertified===0]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
