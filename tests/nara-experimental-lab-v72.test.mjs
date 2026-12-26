import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runExperimentalLabV72} from '../scripts/lib/nara-experimental-lab-v72.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../docs/nara/'+f,import.meta.url),'utf8'));
const input={reasoning:read('reasoning-v9-candidate.json'),answers:read('answers-v11-candidate.json'),manifest:read('v42-index-comparison.json')};
for(const [scenario,expected,completed] of [['clear','hypothetical_objective_met',3],['obstacle','hypothetical_objective_not_met',1]])test('actual V21–V72 chain: '+scenario,()=>{const r=runExperimentalLabV72({...input,scenario});assert.equal(r.evaluation.status,expected);assert.equal(r.evaluation.completed,completed);assert.equal(r.executionAuthorized,false);assert.deepEqual(r.evaluation.actions,[]);});
test('reject unrecognized scenario',()=>assert.throws(()=>runExperimentalLabV72({...input,scenario:'execute'})));
test('owner guard and feature flag retained',()=>{const a=readFileSync(new URL('../app/admin/nara-conocimiento/experimental-action.ts',import.meta.url),'utf8');assert.match(a,/await requireOwner\(user.id\)/);assert.match(a,/GARCILOGA_NARA_SITE_BRAIN_ENABLED/);});
