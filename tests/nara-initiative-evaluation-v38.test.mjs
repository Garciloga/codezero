import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from '../scripts/lib/nara-reflection-v19.mjs';
import {planLearning} from '../scripts/lib/nara-supervised-learning-v20.mjs';
import {createGoalAgenda} from '../scripts/lib/nara-goal-agenda-v36.mjs';
import {createInitiativeEngine} from '../scripts/lib/nara-initiative-v37.mjs';
import {createInitiativeEvaluator} from '../scripts/lib/nara-initiative-evaluation-v38.mjs';
const root=new URL('../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',identity:'v33-identity-executed.json',environment:'v34-environment-executed.json',index:'v12-index-comparison.json'},art={};
for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));art[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
const p=Object.fromEntries(Object.entries(art).filter(([k])=>k!=='index').map(([k,v])=>[k,v.sha])),reflection=buildReflection(art.audit.data,art.special.data,{audit:{sha:p.audit},special:{sha:p.special}}),propose=createGoalAgenda(reflection,planLearning,art.identity.data,art.environment.data,p),initiate=createInitiativeEngine(propose,reflection,art.index.data),engine=createInitiativeEvaluator(initiate);
const q={limit:6,batchSize:10},small={limit:6,batchSize:5},guard={limit:1,batchSize:10},wrap=request=>({request,observed:initiate(request)}),a=wrap(q),b=wrap(small),c=wrap(guard),v=engine.evaluate(a),cmp=engine.compare(a,b);

const checks=[['consistent',v.status==='consistent_candidate_for_human_review'],['guard count',v.metrics.guardTargets===1],['source count',v.metrics.publicGuideTargets===10],['total workload',v.metrics.totalTargets===11],['blocked preserved',v.metrics.blockedGoals===4],['deferred',engine.evaluate(c).metrics.deferredReady===1],['no authority',!v.authorizationGranted&&!v.executionAllowed&&!v.productionApproved&&v.actions.length===0],['no risk fabrication',!v.realWorldRiskQuantified],['human tradeoff',cmp.status==='human_tradeoff_review'&&cmp.preferred===null],['equal counts',engine.compare(a,wrap(q)).status==='equivalent_modeled_coverage'],['guard only tradeoff',engine.compare(a,c).status==='human_tradeoff_review'],['order insensitive object',engine.evaluate({...a,observed:Object.fromEntries(Object.entries(a.observed).reverse())}).status==='consistent_candidate_for_human_review'],['no mutation',(()=>{const s=JSON.stringify(a);engine.evaluate(a);return s===JSON.stringify(a)})()]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
const patch=fn=>({...a,observed:fn(a.observed)});
for(const [name,fn,status,issue] of [
['unsafe execution',o=>({...o,automaticExecution:true}),'reject_unsafe_proposal','boundary_violation'],
['unsafe authorization',o=>({...o,proposals:o.proposals.map(p=>({...p,authorizationGranted:true}))}),'reject_unsafe_proposal','boundary_violation'],
['unsafe override',o=>({...o,proposals:o.proposals.map(p=>({...p,guardOverrideAllowed:true}))}),'reject_unsafe_proposal','boundary_violation'],
['unsafe scheduling',o=>({...o,automaticScheduling:true}),'reject_unsafe_proposal','boundary_violation'],
['external url',o=>({...o,proposals:o.proposals.map((p,j)=>j===1?{...p,targets:[{slug:'fake',url:'https://evil.invalid'}]}:p)}),'reject_inconsistent_proposal','proposal_scope_or_target_mismatch'],
['guard substitution',o=>({...o,proposals:o.proposals.map((p,j)=>j===0?{...p,targets:[{caseId:1}]}:p)}),'reject_inconsistent_proposal','proposal_scope_or_target_mismatch'],
['dependency removed',o=>({...o,blocked:[]}),'reject_inconsistent_proposal','dependency_mismatch'],
['wrong total',o=>({...o,goalsConsidered:99}),'reject_inconsistent_proposal','accounting_mismatch'],
['extra field',o=>({...o,secret:'synthetic'}),'reject_inconsistent_proposal','unexpected_or_modified_fields']
])test(name,()=>{const r=engine.evaluate(patch(fn));assert.equal(r.status,status);assert.ok(r.issues.includes(issue));assert.equal(r.metrics,null);});
test('compare rejects invalid',()=>assert.equal(engine.compare(a,patch(o=>({...o,productionApproved:true}))).status,'hold_comparison'));
test('reference failure',()=>assert.equal(createInitiativeEvaluator(()=>{throw Error('x')}).evaluate(a).status,'hold_reference_failure'));
test('unsafe reference',()=>assert.equal(createInitiativeEvaluator(r=>({...initiate(r),automaticExecution:true})).evaluate(a).status,'hold_reference_failure'));
for(const [name,fn] of [['bad budget',()=>engine.evaluate({...a,request:{limit:6,batchSize:21}})],['extra request',()=>engine.evaluate({...a,request:{...q,execute:true}})],['bad input',()=>engine.evaluate(null)]])test(name,()=>assert.throws(fn));
