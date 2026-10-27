import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceCase} from '../lib/detroid/f1-reference-case.ts';
import {auditF1ScenarioPartitions} from '../lib/detroid/f1-scenario-audit.ts';

// End-to-end mechanical gate for the real candidate, not professional grading.
// Keep the cap: a larger future graph must report incomplete, never pass silently.
for(const difficulty of ['standard','constrained'])test(`reference ${difficulty} exhausts its research/decision frontier across bounded partitions`,()=>{
 const c=referenceCase(difficulty);let previous=null,final=null;
 for(const report of auditF1ScenarioPartitions(c,{partitionSize:500,maxStates:100000})){
  assert.equal(report.scenario,c.scenario.id);assert.equal(report.version,c.scenario.version);
  assert.equal(report.rubricVersion,c.rubricVersion);assert.equal(report.difficulty,difficulty);
  assert.equal(report.limitReached,false);assert.deepEqual(report.issues,[]);
  assert.ok(report.visitedStates<=report.maxStates);assert.ok(report.processedStates<=report.visitedStates);
  if(previous){
   assert.equal(report.partition,previous.partition+1);
   assert.ok(report.processedStates>previous.processedStates);assert.ok(report.processedStates-previous.processedStates<=500);
   assert.ok(report.visitedStates>=previous.visitedStates);assert.ok(report.terminalStates>=previous.terminalStates);
  }
  if(!report.exhausted){assert.equal(report.status,'incomplete');assert.ok(report.frontierStates>0);}
  previous=report;final=report;
 }
 assert.ok(final);assert.equal(final.status,'complete');assert.equal(final.exhausted,true);
 assert.equal(final.frontierStates,0);assert.equal(final.visitedStates,final.processedStates);
 assert.ok(final.processedStates>2000);assert.ok(final.terminalStates>0);
 assert.equal(final.grantsIndependentEvidence,false);assert.equal(final.requiresProfessionalReview,true);
});
