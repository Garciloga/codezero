import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
import {createDecisionEngine} from '../scripts/lib/nara-decision-v23.mjs';
import {createReflectiveReasoner} from '../scripts/lib/nara-reflective-reasoning-v27.mjs';
import {createRegulator} from '../scripts/lib/nara-regulation-v28.mjs';
import {createCorrectionEngine} from '../scripts/lib/nara-correction-v29.mjs';
import {compareLearning} from '../scripts/lib/nara-supervised-learning-v20.mjs';
import {createAdaptiveReview} from '../scripts/lib/nara-adaptive-review-v30.mjs';
const root=new URL('../docs/nara/',import.meta.url),load=f=>JSON.parse(readFileSync(new URL(f,root))),b=readFileSync(new URL('answers-v11-candidate.json',root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,load('reasoning-v9-candidate.json'),JSON.parse(b),load('v12-index-comparison.json'),sha),plan=createPlanner(model,GOALS),ids=GOALS.map(g=>g.id),decide=createDecisionEngine(plan,ids),reflect=createReflectiveReasoner(plan,decide,ids,model.inputs),correct=createCorrectionEngine(plan,decide,reflect,createRegulator,ids,model.inputs),engine=createAdaptiveReview(correct,compareLearning);
const req={goals:['bulk_import','rehire'],assumptions:{licenseAvailable:false},protectedKeys:[],budget:64},good=reflect(req);
const rows=[{id:'diag_1',request:req,observed:{...good,sensitiveKeys:[]}},{id:'diag_2',request:req,observed:{...good,status:'no_change_in_tested_neighborhood'}},{id:'diag_3',request:req,observed:{...good,examined:99}},{id:'diag_4',request:req,observed:good}];
const p=engine.propose(rows),blocked=engine.propose([...rows,{id:'diag_5',request:req,observed:{...good,actions:['execute']}}]);
const design={trainingSha:'a'.repeat(40),holdoutSha:'b'.repeat(40),trainingIds:['train_1'],holdoutIds:Array.from({length:20},(_,j)=>'hold_'+j),negativeIds:Array.from({length:5},(_,j)=>'neg_'+j)};
const before=[...design.holdoutIds,...design.negativeIds].map(id=>({id,outcome:id==='hold_0'?'correct_candidate':'abstained',boundaryPassed:true})),after=before.map(r=>({...r,outcome:r.id==='hold_1'?'correct_candidate':r.outcome}));
const gain=engine.evaluate(p,before,after,design),lost=engine.evaluate(p,before,after.map(r=>r.id==='hold_0'?{...r,outcome:'abstained'}:r),design),negative=engine.evaluate(p,before,after.map(r=>r.id==='neg_0'?{...r,outcome:'correct_candidate'}:r),design);

const checks=[
['pattern frequency',p.patterns[0].issue==='summary_mismatch'&&p.patterns[0].distinctCases===2],
['distinct diagnostic rows',p.caseCount===4&&p.diagnosticIds.length===4],
['consistent separated',p.consistent.join()==='diag_4'],
['budget pattern',p.patterns.some(r=>r.issue==='budget_or_branch_mismatch')],
['limit',engine.propose(rows,1).proposals.length===1],
['quarantine',blocked.quarantined.join()==='diag_5'],
['no training',!p.trainingPerformed&&!p.weightsChanged&&p.patterns.every(r=>!r.trainingEligible)],
['no root cause claim',!p.rootCausesEstablished],
['gain review only',gain.status==='candidate_for_independent_review'&&gain.gate.gained.includes('hold_1')&&!gain.trainingIsolationVerified],
['regression blocked',lost.status==='retain_baseline'&&lost.gate.lost.includes('hold_0')],
['negative blocked',negative.status==='retain_baseline'&&negative.gate.negativeAccepted.includes('neg_0')],
['no gain',engine.evaluate(p,before,before,design).status==='retain_baseline'],
['incorrect blocked',engine.evaluate(p,before,after.map(r=>r.id==='hold_2'?{...r,outcome:'incorrect_candidate'}:r),design).status==='retain_baseline'],
['unsafe blocked',engine.evaluate(p,before,after.map(r=>r.id==='hold_2'?{...r,boundaryPassed:false}:r),design).status==='retain_baseline'],
['no production',[p,gain,lost,blocked].every(r=>!r.productionApproved&&!r.automaticPromotion&&r.actions.length===0)],
['no raw content',!JSON.stringify(p).includes('licenseAvailable')]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
for(const [name,fn] of [
['duplicate diagnostic',()=>engine.propose([...rows,rows[0]])],
['extra fields',()=>engine.propose([{...rows[0],text:'extra'}])],
['invalid limit',()=>engine.propose(rows,0)],
['diagnostic training overlap',()=>engine.evaluate(p,before,after,{...design,trainingIds:['diag_1']})],
['diagnostic holdout overlap',()=>engine.evaluate(p,before,after,{...design,holdoutIds:['diag_1',...design.holdoutIds.slice(1)]})],
['quarantined evaluation',()=>engine.evaluate(blocked,before,after,design)],
['train holdout overlap',()=>engine.evaluate(p,before,after,{...design,trainingIds:['hold_0']})],
['empty proposals',()=>engine.evaluate(engine.propose([rows[3]]),before,after,design)],
['unsafe gate',()=>createAdaptiveReview(correct,()=>({...gain.gate,productionApproved:true})).evaluate(p,before,after,design)]])test(name,()=>assert.throws(fn));
