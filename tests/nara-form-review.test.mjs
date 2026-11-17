import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewFormContracts,inspectFormSyntax} from '../scripts/lib/nara-form-review.mjs';
import {publicNeuralCorpus} from '../scripts/lib/nara-neural-dataset.mjs';
const ledger=JSON.parse(await readFile(new URL('../docs/nara/form-review-rules-v1.json',import.meta.url),'utf8'));
const rule=ledger.forms[0],corpus=publicNeuralCorpus();
const texts=Object.fromEntries(await Promise.all(Object.entries(rule.codeEvidence).map(async([kind,e])=>[kind,await readFile(new URL('../'+e.path,import.meta.url),'utf8')])));
test('actual form binds permission, handler, conditional session field and same-origin POST without approval',async()=>{
 const result=await reviewFormContracts(ledger,corpus),r=result.records[0];
 assert.equal(result.formsVerified,1);assert.equal(r.contract.uiPermissionObserved,'ctx.canEditTimeTracking');
 assert.equal(r.contract.httpMethod,'POST');assert.equal(r.contract.endpoint,'/api/v1/punches/correction-request');
 assert.equal(r.contract.controls.find(c=>c.state==='session').visibleWhen,'f.type !== "CLOCK_IN"');
 assert.equal(r.contract.controls.find(c=>c.state==='at').htmlRequired,true);
 assert.equal(r.contract.authorizationCertified,false);assert.equal(r.equivalenceEstablished,false);assert.equal(result.labelChangesApplied,0);
 assert.deepEqual(r.faqs.map(f=>f.conditionalSessionMentioned),[false,true]);
});
test('changed permissions, component imports, handler and endpoint fail instead of certifying a different flow',()=>{
 for(const changed of [
  {...texts,page:texts.page.replace('ctx.canEditTimeTracking&&<CorrectionForm','ctx.canViewTimeTracking&&<CorrectionForm')},
  {...texts,page:texts.page.replace('"./correction-form"','"./different-form"')},
  {...texts,component:texts.component.replace('onSubmit={submit}','onSubmit={otherHandler}')},
  {...texts,component:texts.component.replace('/api/v1/punches/correction-request','/api/another-endpoint')},
  {...texts,component:texts.component.replace('e.preventDefault();','')}
 ])assert.throws(()=>inspectFormSyntax(rule,changed),/FORM_REVIEW_/);
});
test('fields, conditional visibility, required=false and payload substitutions cannot be silently accepted',()=>{
 for(const component of [
  texts.component.replace('f.type !== "CLOCK_IN" && <label','f.type === "CLOCK_IN" && <label'),
  texts.component.replace('type="datetime-local" required','type="datetime-local" required={false}'),
  texts.component.replace('reasonCode: f.reason','reasonCode: f.comment'),
  texts.component.replace('value={f.reason}','value={f.type}')
 ])assert.throws(()=>inspectFormSyntax(rule,{...texts,component}),/FORM_REVIEW_/);
});
test('dynamic busy labels, duplicate attributes and HTTP method/credentials drift are rejected',()=>{
 for(const component of [
  texts.component.replace('disabled={busy}','disabled={false}'),
  texts.component.replace('"Solicitar corrección"','"Otra acción"'),
  texts.component.replace('onSubmit={submit}','onSubmit={submit} onSubmit={other}'),
  texts.component.replace('onSubmit={submit}','onSubmit={submit} {...unknown}')
 ])assert.throws(()=>inspectFormSyntax(rule,{...texts,component}),/FORM_REVIEW_/);
 for(const api of [texts.api.replace('method: "POST"','method: "GET"'),texts.api.replace('credentials: "same-origin"','credentials: "include"')])
  assert.throws(()=>inspectFormSyntax(rule,{...texts,api}),/FORM_REVIEW_/);
});
test('AST inspection never executes application source or mutates inputs',()=>{
 const before=structuredClone({rule,texts});
 const synthetic={...texts,component:'throw new Error("SOURCE_MUST_NOT_EXECUTE");\n'+texts.component};
 assert.equal(inspectFormSyntax(rule,synthetic).codeExecuted,false);assert.deepEqual({rule,texts},before);
});
test('source hashes, private metadata and approval assertions fail closed',async()=>{
 const changed=structuredClone(ledger);changed.forms[0].codeEvidence.page.sha256='wrong';
 await assert.rejects(()=>reviewFormContracts(changed,corpus),/CODE_CHANGED/);
 for(const bad of [{...ledger,ownerApproved:true},{...ledger,independent:true},{...ledger,user_id:'PRIVATE'}])
  await assert.rejects(()=>reviewFormContracts(bad,corpus),/INVALID_LEDGER/);
 const fake=structuredClone(ledger);fake.forms[0].faqs[0].user_id='PRIVATE';
 await assert.rejects(()=>reviewFormContracts(fake,corpus),/INVALID_FAQ/);
 const missing=structuredClone(ledger);delete missing.forms[0].id;
 await assert.rejects(()=>reviewFormContracts(missing,corpus),/INVALID_RULE/);
 await assert.rejects(()=>reviewFormContracts({...ledger,forms:[rule,rule]},corpus),/INVALID_RULE/);
 const pages=structuredClone(corpus.pages);pages.find(p=>p.url===rule.faqs[0].url).text+=' changed';
 await assert.rejects(()=>reviewFormContracts(ledger,{...corpus,pages}),/NONLITERAL_FAQ/);
});
