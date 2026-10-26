import test from 'node:test';
import assert from 'node:assert/strict';
import {completion,competencySignals,campaignProgress} from '../lib/detroid/progress.ts';
const now='2026-10-26T12:00:00Z',targets=[{competency:'planning',expected:3}];
const evidence=(id,caseId,level=3,review='reviewed')=>({id,caseId,level,review,competency:'planning',observedAt:'2026-10-20T12:00:00Z',assistance:'independent'});
test('missing evidence is unknown rather than deficiency',()=>{
 const [s]=competencySignals([],targets,now);assert.equal(s.indicative,null);assert.equal(s.status,'insufficient_evidence');
});
test('repetition and pending work cannot fabricate coverage',()=>{
 const [s]=competencySignals([evidence('a','same'),evidence('b','same'),evidence('c','same'),evidence('d','new',0,'pending')],targets,now);
 assert.equal(s.cases,1);assert.equal(s.pending,1);assert.equal(s.indicative,null);
});
test('reviewed diverse cases support transparent conservative practice signal',()=>{
 const [s]=competencySignals([evidence('a','one'),evidence('b','two',2),evidence('c','three')],targets,now);
 assert.equal(s.status,'needs_practice');assert.equal(s.indicative,2);assert.deepEqual(s.evidenceIds,['a','b','c']);
});
test('future and malformed scores excluded; latest correction changes signal',()=>{
 const bad={...evidence('future','four'),observedAt:'2027-01-01'},invalid=evidence('invalid','five',NaN);
 const fix={...evidence('fix','two',3),observedAt:'2026-10-25T12:00:00Z'};
 const [s]=competencySignals([evidence('a','one'),evidence('b','two',1),evidence('c','three'),bad,invalid,fix],targets,now);
 assert.equal(s.cases,3);assert.equal(s.status,'supported');assert.ok(s.evidenceIds.includes('fix'));assert.ok(!s.evidenceIds.includes('b'));
});
test('progress deduplicates and excludes foreign chapters without mixing scales',()=>{
 assert.deepEqual(completion(['one','one','foreign'],['one','two']),{done:1,total:2,percent:50});
 assert.equal(completion([],[]).percent,null);
 const p=campaignProgress({completedChapters:['one'],applicableChapters:['one','two'],visitedAlternatives:[],explorableAlternatives:['a'],finishedActions:[],assignedActions:[]});
 assert.equal(p.campaign.percent,50);assert.equal(p.exploration.percent,0);assert.equal(p.developmentPlan.percent,null);assert.equal(p.competencies,undefined);
});
