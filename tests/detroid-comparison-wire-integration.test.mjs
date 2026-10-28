import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {presentSavedComparison} from '../lib/detroid/comparison-presentation.ts';
import {validComparison} from '../app/components/detroid/experience/comparison-projection.ts';

const PRIVATE='PRIVATE_CONTEXT_NEVER_SERIALIZE';
const cmd=(node,choice,requestId)=>({
 node,choice,requestId,
 reason:'Reviso señales del caso antes de responder. '+PRIVATE,
 confidence:62,assistance:'independent',
});
const left={id:'attempt_A',revision:2,scenarioId:FIRST_CHAPTER.id,scenarioVersion:FIRST_CHAPTER.version,
 commands:[cmd('request','promise','ra'),cmd('commitment','check','rb'),cmd('review','recover','rc')]};
const right={id:'attempt_B',revision:3,scenarioId:FIRST_CHAPTER.id,scenarioVersion:FIRST_CHAPTER.version,
 commands:[cmd('request','investigate','sa'),cmd('findings','training','sb'),cmd('commitment','check','sc'),cmd('review','maintain','sd')]};

test('server projection redacts private reasoning before comparison UI',()=>{
 const raw=compareSavedAttempts(FIRST_CHAPTER,left,right);
 assert.ok(JSON.stringify(raw).includes(PRIVATE));
 assert.equal(validComparison(raw),false);
 const safe=presentSavedComparison(raw);
 assert.equal(safe.reasonTextIncluded,false);
 assert.equal(safe.grantsIndependentEvidence,false);
 assert.equal(safe.outcomesAreSimulated,true);
 assert.equal(validComparison(safe),true);
 const wire=JSON.stringify(safe);
 assert.equal(wire.includes(PRIVATE),false);
 for(const hidden of ['"requestId"','"reason"','"pending"','"later"','"rubric"','"certificate"'])
  assert.equal(wire.includes(hidden),false,hidden);
});
test('redacted viewer denies stale, malformed or non-redacted server output',()=>{
 const safe=presentSavedComparison(compareSavedAttempts(FIRST_CHAPTER,left,right));
 assert.equal(validComparison({...safe,reasonTextIncluded:true}),false);
 assert.equal(validComparison({...safe,kind:'saved_attempt_comparison'}),false);
 assert.equal(validComparison({...safe,left:safe.right}),false);
});
test('comparison stays descriptive without cross-attempt certification',()=>{
 const safe=presentSavedComparison(compareSavedAttempts(FIRST_CHAPTER,left,right));
 assert.equal(safe.metrics.every(x=>Number.isFinite(x.difference)),true);
 assert.equal(safe.summary.sharedNodes>=1,true);
 assert.equal(safe.nodes.some(x=>x.presence==='left_only'||x.presence==='right_only'),true);
 assert.equal(Object.hasOwn(safe,'winner'),false);
 assert.equal(Object.hasOwn(safe,'competencyLevel'),false);
});
