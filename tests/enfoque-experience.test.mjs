import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SIMULATOR_SCENARIOS,startSimulation,applyChoice,summarizeSimulation} from '../lib/situation-simulator.ts';
import {rewindSimulation} from '../lib/simulation-replay.ts';
import {passportStatus} from '../lib/professional-passport.ts';
import {messageSection} from '../lib/localization/section.ts';

test('rewinding every decision restores the exact preceding metrics for every scenario',()=>{
 for(const scenario of SIMULATOR_SCENARIOS){
  const states=[startSimulation(scenario.key)];
  for(const step of scenario.steps)states.push(applyChoice(states.at(-1),step.options.findIndex(o=>o.quality===3)));
  const end=structuredClone(states.at(-1));
  for(let step=0;step<scenario.steps.length;step++)assert.deepEqual(rewindSimulation(end,step,SIMULATOR_SCENARIOS),states[step]);
  assert.deepEqual(end,states.at(-1));
 }
});
test('discarded critical choices and their penalties do not survive a rewind',()=>{
 for(const scenario of SIMULATOR_SCENARIOS){
  const critical=scenario.steps.findIndex(step=>step.options.some(o=>o.critical));
  let state=startSimulation(scenario.key);
  scenario.steps.forEach((step,i)=>{state=applyChoice(state,step.options.findIndex(o=>i===critical?o.critical:o.quality===3));});
  assert.equal(summarizeSimulation(state).critical,1);
  state=rewindSimulation(state,critical,SIMULATOR_SCENARIOS);
  for(const step of scenario.steps.slice(critical))state=applyChoice(state,step.options.findIndex(o=>o.quality===3));
  assert.equal(summarizeSimulation(state).critical,0);assert.equal(summarizeSimulation(state).score,100);
 }
});
test('rewind rejects unavailable, negative, noninteger and future steps',()=>{
 const state=applyChoice(startSimulation(SIMULATOR_SCENARIOS[0].key),0);
 for(const step of [-1,1,20,0.5,NaN,Infinity])assert.throws(()=>rewindSimulation(state,step,SIMULATOR_SCENARIOS),/INVALID_REWIND/);
 assert.throws(()=>rewindSimulation(startSimulation(SIMULATOR_SCENARIOS[0].key),0,SIMULATOR_SCENARIOS),/INVALID_REWIND/);
});
test('passport never equates insufficient evidence or practice with demonstrated autonomy',()=>{
 for(const [level,count] of [[0,0],[3,0],[3,2],[2,10],[1,3],[4,1]])assert.notEqual(passportStatus(level,count).key,'demonstrated');
 assert.equal(passportStatus(3,3).key,'demonstrated');assert.equal(passportStatus(4,5).key,'demonstrated');
 assert.equal(passportStatus(1,1).key,'practiced');assert.equal(passportStatus(0,0).key,'developing');
 for(const level of [NaN,Infinity,8,3.5])assert.notEqual(passportStatus(level,3).key,'demonstrated');
});

test('new experience routes select their own lightweight client translation catalog',()=>{
 for(const path of ['/pasaporte','/practicar','/simulator'])assert.equal(messageSection(path),'focus');
 assert.equal(messageSection('/inicio'),'learning');
 assert.equal(messageSection('/teams/example'),'teams');
 assert.equal(messageSection('/simulator-other'),'public');
});
