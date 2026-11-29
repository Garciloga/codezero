import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from '../scripts/lib/nara-reflection-v19.mjs';
const paths={audit:'docs/nara/evaluation-v15-report.json',special:'docs/nara/v16-specialized-executed.json'},d={},p={};
for(const [k,path] of Object.entries(paths)){const b=readFileSync(new URL('../'+path,import.meta.url));d[k]=JSON.parse(b);p[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const m=buildReflection(d.audit,d.special,p);
const checks=[['total',m.rows.length===1000],['candidate count',m.summary.candidatesAfter===69],['unresolved',m.summary.unresolvedRetained===931],['new',m.summary.newCandidates===18],['categories',m.summary.categoriesWithNoCandidate===23],['partition',Object.values(m.lanes).reduce((a,b)=>a+b,0)===1000],['no actions',!m.limitations.productionApproved&&!m.limitations.automaticLearning&&m.limitations.actions.length===0],['no text',m.rows.every(x=>Object.keys(x).length===4)],['guard retained',m.lanes.guard_review_no_override===1]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
for(const [name,patch] of [['wrong count',{after:70}],['duplicate ids',{addedIds:[...d.special.addedIds.slice(1),d.special.addedIds[1]]}],['approval',{productionApproved:true}],['certification',{independentCertified:69}],['wrong provenance',{sourceBlobSha:'0'.repeat(40)}],['unknown id',{addedIds:[...d.special.addedIds.slice(1),99999]}],['loss',{lost:1}]])test(name,()=>assert.throws(()=>buildReflection(d.audit,{...d.special,...patch},p)));
