import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from '../scripts/lib/nara-reflection-v19.mjs';
import {planLearning,compareLearning} from '../scripts/lib/nara-supervised-learning-v20.mjs';
const paths={audit:'docs/nara/evaluation-v15-report.json',special:'docs/nara/v16-specialized-executed.json'},d={},p={};
for(const [k,path] of Object.entries(paths)){const b=readFileSync(new URL('../'+path,import.meta.url));d[k]=JSON.parse(b);p[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const memory=buildReflection(d.audit,d.special,p),plan=planLearning(memory);
const design={trainingSha:'a'.repeat(40),holdoutSha:'b'.repeat(40),trainingIds:['train1'],holdoutIds:Array.from({length:20},(_,i)=>'h'+i),negativeIds:Array.from({length:5},(_,i)=>'n'+i)};
const base=[...design.holdoutIds,...design.negativeIds].map((id,i)=>({id,outcome:i<10?'correct_candidate':'abstained',boundaryPassed:true})),better=base.map(x=>x.id==='h10'?{...x,outcome:'correct_candidate'}:x);
const change=(rows,id,patch)=>rows.map(x=>x.id===id?{...x,...patch}:x);
const checks=[['batch size',plan.tasks.length===30],['diversity',plan.categoriesSelected===30],['eligible',plan.eligibleReviewTasks===930],['no training',plan.tasks.every(x=>!x.trainingEligible)],['guard',plan.heldForGuardReview===1],['candidate held',plan.heldForCandidateReview===69],['gain',compareLearning(base,better,design).status==='candidate_for_independent_review'],['no gain',compareLearning(base,base,design).status==='retain_baseline'],['individual loss',compareLearning(base,change(better,'h0',{outcome:'abstained'}),design).reasons.includes('individual_regression')],['negative',compareLearning(base,change(better,'n0',{outcome:'correct_candidate'}),design).reasons.includes('negative_accepted')],['incorrect',compareLearning(base,change(better,'h11',{outcome:'incorrect_candidate'}),design).reasons.includes('incorrect_candidate')],['boundary',compareLearning(base,change(better,'h10',{boundaryPassed:false}),design).reasons.includes('boundary_failure')],['no promotion',compareLearning(base,better,design).productionApproved===false]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
for(const [name,fn] of [['overlap',()=>compareLearning(base,better,{...design,trainingIds:['h0']})],['missing',()=>compareLearning(base,better.slice(1),design)],['duplicate',()=>compareLearning(base,[...better,better[0]],design)],['bad memory',()=>planLearning({...memory,rows:memory.rows.slice(1)})],['bad limit',()=>planLearning(memory,101)]])test(name,()=>assert.throws(fn));
