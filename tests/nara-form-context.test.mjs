import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewFormContexts,projectFormContext,evaluateStaticExpression} from '../scripts/lib/nara-form-context.mjs';
import {publicNeuralCorpus} from '../scripts/lib/nara-neural-dataset.mjs';
const read=async p=>JSON.parse(await readFile(new URL('../docs/nara/'+p,import.meta.url),'utf8'));
const ledger=await read('form-review-rules-v1.json'),fixture=await read('form-context-cases-v1.json'),evidence=await read('form-review-evidence.json');
const contract=evidence.records[0].contract,corpus=publicNeuralCorpus(),options={types:['CLOCK_IN','BREAK_START','BREAK_END','CLOCK_OUT'],reasons:['FORGOT_PUNCH']};
test('ten synthetic projections preserve conditional session, empty fields and no-execution boundaries',async()=>{
 const r=await reviewFormContexts(ledger,fixture,corpus);assert.equal(r.cases,10);assert.equal(r.passed,10);
 assert.ok(r.records.every(c=>!c.applicationCodeExecuted&&!c.endpointCalled&&c.apiAuthorization==='NOT_TESTED'&&c.businessValidity==='NOT_EVALUATED'));
 assert.equal(r.records.find(c=>c.id==='clock_in').sessionPayloadPresent,false);
 assert.equal(r.records.find(c=>c.id==='break_start').breakKind,'UNPAID_MEAL');
 assert.deepEqual(r.records.find(c=>c.id==='missing_session_and_time').missingHtmlRequired,['session','at']);
 assert.equal(r.records.find(c=>c.id==='permission_false').payloadKeys.length,0);
});
test('FAQ observations change with context without declaring a guide or equivalence incorrect',async()=>{
 const r=await reviewFormContexts(ledger,fixture,corpus);
 assert.ok(r.records.find(c=>c.id==='clock_in').faqContext.every(f=>f.finding==='no_session_omission_identified_in_this_projection'));
 assert.equal(r.records.find(c=>c.id==='clock_out').faqContext[0].finding,'review_conditional_session_context');
 assert.ok(r.records.flatMap(c=>c.faqContext).every(f=>!f.equivalenceApproved));
});
test('expression interpreter supports source conditionals but rejects calls, globals and prototype access',()=>{
 const values={f:{type:'CLOCK_IN',session:'synthetic'}};
 assert.equal(evaluateStaticExpression('f.type === "CLOCK_IN" ? undefined : f.session || undefined',values),undefined);
 assert.equal(evaluateStaticExpression('false && unknown.property',values),false);
 for(const text of ['fetch("https://example.invalid")','process.env','f.constructor','f.__proto__','(()=>123)()','1 + 2','f["session"]'])
  assert.throws(()=>evaluateStaticExpression(text,values),/FORM_CONTEXT_/);
});
test('date conversion stays symbolic even for an invalid date and never becomes a wire payload',()=>{
 assert.deepEqual(evaluateStaticExpression('new Date(f.at).toISOString()',{f:{at:'NOT_A_DATE'}}),{kind:'date_conversion_deferred'});
 assert.throws(()=>evaluateStaticExpression('Date.now()',{}),/UNSUPPORTED_EXPRESSION/);
 const r=projectFormContext(contract,fixture.cases[0],options);
 assert.equal(r.requestedTimeState,'conversion_deferred');assert.equal('payload' in r,false);
 assert.ok(!JSON.stringify(r).includes('synthetic_session'));
});
test('identities, invalid source modes, stale rules and approval claims cannot enter projections',async()=>{
 for(const s of [{...fixture.cases[0],user_id:'PRIVATE'},{...fixture.cases[0],type:'INVENTED_MODE'},{...fixture.cases[0],hasSession:'PRIVATE'}])
  assert.throws(()=>projectFormContext(contract,s,options),/INVALID_SCENARIO/);
 for(const f of [{...fixture,rulesHash:'wrong'},{...fixture,independent:true},{...fixture,usedForTraining:true},{...fixture,ownerApproved:true},{...fixture,cases:[]}])
  await assert.rejects(()=>reviewFormContexts(ledger,f,corpus),/INVALID_FIXTURE/);
});
test('failed expectations stay failed rather than modifying cases or training labels',async()=>{
 const changed=structuredClone(fixture);changed.cases.find(c=>c.id==='missing_session').expected.sessionVisible=false;
 const before=structuredClone(changed),r=await reviewFormContexts(ledger,changed,corpus);
 assert.equal(r.passed,9);assert.deepEqual(changed,before);assert.equal(r.labelChangesApplied,0);assert.equal(r.trainingPerformed,false);
 assert.ok(r.records.find(c=>c.id==='missing_session').mismatches.includes('sessionVisible'));
});
