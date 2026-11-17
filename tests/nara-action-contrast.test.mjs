import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {evaluateActionContrast} from '../scripts/lib/nara-action-contrast.mjs';
const read=async p=>JSON.parse(await readFile(new URL('../docs/nara/'+p,import.meta.url),'utf8'));
const fixture=await read('action-review-contrast-v1.json'),ledger=await read('action-review-rules-v1.json'),packet=await read('pair-provenance-evidence.json');
test('controlled contrasts preserve four positives and reject all 21 negative conditions',()=>{
 const result=evaluateActionContrast(fixture,ledger,packet);
 assert.equal(result.cases,25);assert.equal(result.passed,25);assert.equal(result.falseProposals,0);assert.equal(result.missedProposals,0);
 assert.equal(result.records.filter(r=>r.shouldPropose).length,4);assert.equal(result.independent,false);assert.equal(result.usedForTraining,false);
});
test('fixture provenance cannot claim independent or training status',()=>{
 for(const changed of [{...fixture,independent:true},{...fixture,usedForTraining:true}])
  assert.throws(()=>evaluateActionContrast(changed,ledger,packet),/INVALID_INPUT/);
 assert.throws(()=>evaluateActionContrast(fixture,{...ledger,packetHash:'changed'},packet),/INVALID_INPUT/);
});
test('altered sources and duplicate case IDs fail instead of producing an incomplete score',()=>{
 assert.throws(()=>evaluateActionContrast({...fixture,sourceTargetPageHash:'wrong'},ledger,packet),/SOURCE_CHANGED/);
 const duplicate=structuredClone(fixture);duplicate.cases.push(duplicate.cases[0]);
 assert.throws(()=>evaluateActionContrast(duplicate,ledger,packet),/SOURCE_CHANGED/);
});
test('synthetic mutations cannot masquerade as the literal public baseline',()=>{
 const altered=structuredClone(fixture);altered.cases[0].candidateAnswer+=' Invented policy.';
 assert.throws(()=>evaluateActionContrast(altered,ledger,packet),/NONLITERAL_BASE/);
 const query=structuredClone(fixture);query.cases[0].query='A different question';
 assert.throws(()=>evaluateActionContrast(query,ledger,packet),/NONLITERAL_BASE/);
});
test('evaluation never mutates labels, cases or the approval ledger',()=>{
 const before=structuredClone({fixture,ledger,packet});evaluateActionContrast(fixture,ledger,packet);
 assert.deepEqual({fixture,ledger,packet},before);
 const invalid=structuredClone(fixture);delete invalid.cases[0].shouldPropose;
 assert.throws(()=>evaluateActionContrast(invalid,ledger,packet),/INVALID_CASE/);
});
