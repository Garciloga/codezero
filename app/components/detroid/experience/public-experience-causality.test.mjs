import test from 'node:test';
import assert from 'node:assert/strict';
import {publicExperienceView} from './public-experience.ts';
const fixture=()=>({kind:'ready',journey:{id:'attempt_one',revision:2,company:'Simulada',scenario:'scenario_a',version:1,finished:false,current:'step_next',nodes:[{id:'step_one',title:'Primero',status:'visited',decision:{sequence:1,choice:'option_a',label:'Opción A',reason:'Motivo personal suficiente',confidence:70,assistance:'independent',before:{trust:0},after:{trust:1},effects:[]}},{id:'step_next',title:'Siguiente',status:'current',decision:null}],edges:[{from:'step_one',to:'step_next',sequence:1}],choices:[{id:'option_b',label:'Siguiente'}]}});
test('real file: valid observed journey remains ready',()=>assert.equal(publicExperienceView(fixture()).kind,'ready'));
test('real file: same-event effect recorded by engine is accepted',()=>{const v=fixture();v.journey.nodes[0].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:2}}];const out=publicExperienceView(v);assert.equal(out.kind,'ready');assert.deepEqual(out.journey.nodes[0].decision.effects[0].delta,{trust:2})});
test('real file: future cause is rejected',()=>{const v=fixture();v.journey.nodes[0].decision.effects=[{key:'2-0',causeSequence:2,observedSequence:1,delta:{trust:2}}];assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: nonexistent earlier cause is rejected',()=>{const v=fixture();v.journey.nodes[0].decision.sequence=2;v.journey.edges[0].sequence=2;v.journey.nodes[0].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:2,delta:{trust:2}}];assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: observedSequence must be the current recorded decision',()=>{const v=fixture();v.journey.nodes[0].decision.effects=[{key:'1-0',causeSequence:1,observedSequence:2,delta:{trust:2}}];assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: repository private fields are never serialized',()=>{const v=fixture();v.journey.secret='should_not_leak';v.journey.nodes[0].decision.user_id='should_not_leak';const out=publicExperienceView(v);assert.equal(out.kind,'ready');assert.ok(!JSON.stringify(out).includes('should_not_leak'))});
test('real file: impossible skipped ordinal is rejected',()=>{const v=fixture();v.journey.nodes[0].decision.sequence=9;v.journey.edges[0].sequence=9;assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: synthetic edge between existing but wrong nodes is rejected',()=>{const v=fixture();v.journey.edges[0].from='step_next';v.journey.edges[0].to='step_one';assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: missing observed-path edge is rejected',()=>{const v=fixture();v.journey.edges=[];assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: current step must be last and undecided',()=>{const v=fixture();v.journey.nodes[0].status='current';assert.equal(publicExperienceView(v).kind,'denied')});
test('real file: completed journey with no available options is allowed',()=>{const v=fixture();v.journey.finished=true;v.journey.nodes[1].status='completed';v.journey.choices=[];assert.equal(publicExperienceView(v).kind,'ready')});


test('rejects injected event identity even when causal ordinals are valid',()=>{
 const v=fixture();v.journey.nodes[0].decision.effects=[
   {key:'SECRET_REQUEST',causeSequence:1,observedSequence:1,delta:{trust:1}}];
 assert.equal(publicExperienceView(v).kind,'denied');
});
test('rejects causal keys claiming a different originating decision',()=>{
 const v=fixture();v.journey.nodes[0].decision.effects=[
   {key:'2-0',causeSequence:1,observedSequence:1,delta:{trust:1}}];
 assert.equal(publicExperienceView(v).kind,'denied');
});
test('rejects two observed effects carrying the same engine identity',()=>{
 const v=fixture();v.journey.nodes[0].decision.effects=[
   {key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:1}},
   {key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:1}}];
 assert.equal(publicExperienceView(v).kind,'denied');
});
test('preserves distinct observed effects from the same legitimate cause',()=>{
 const v=fixture();v.journey.nodes[0].decision.effects=[
   {key:'1-0',causeSequence:1,observedSequence:1,delta:{trust:1}},
   {key:'1-1',causeSequence:1,observedSequence:1,delta:{trust:2}}];
 const result=publicExperienceView(v);
 assert.equal(result.kind,'ready');
 assert.deepEqual(result.journey.nodes[0].decision.effects.map(e=>e.key),['1-0','1-1']);
});
