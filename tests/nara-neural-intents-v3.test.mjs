import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify,valid} from '../scripts/lib/nara-neural-intents-v3.mjs';
const model=JSON.parse(readFileSync(new URL('../docs/nara/neural-intents-v3-candidate.json',import.meta.url),'utf8'));
test('candidate architecture and heldout evidence',()=>{assert.ok(valid(model));assert.equal(model.evaluation.heldOut,200);assert.equal(model.evaluation.heldOutIds.length,200);assert.ok(model.evaluation.after.loss<model.evaluation.before.loss);assert.equal(model.restrictions.productionApproved,false);assert.equal(model.restrictions.factualAnswers,false);});
test('topic outputs never represent factual answers',()=>{const p=classify(model,'como solicito vacaciones');assert.equal(p.status,'topic_candidate_only');assert.equal(p.ranking.length,3);assert.ok(p.ranking.every(r=>Number.isFinite(r.score)));assert.deepEqual(classify(model,''),{status:'insufficient_evidence',ranking:[]});assert.equal(classify({...model,model:{...model.model,weights:[NaN]}},'hola').status,'insufficient_evidence');});
