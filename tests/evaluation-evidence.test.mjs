import test from 'node:test';import assert from 'node:assert/strict';
import {personPlan,postPlanReport,evaluationCsv} from '../lib/evaluation-report.ts';
const member={user_id:'a',display_name:'A'},start='2026-01-01T00:00:00Z',now=Date.parse('2026-05-01T00:00:00Z');
const assignments=[{user_id:'a',activity_key:'one',competency:'data',created_at:start}];
test('completed work without a score does not pass a scored checkpoint',()=>{
 const p=personPlan(member,assignments,[{user_id:'a',activity_key:'one',completed:true,score:null,observed_at:'2026-01-02T00:00:00Z'}],[],now);
 assert.equal(p.checkpoints[0].status,'met');assert.equal(p.checkpoints[1].status,'insufficient_evidence');assert.equal(p.checkpoints[2].status,'insufficient_evidence');
 const report=postPlanReport([p]);assert.equal(report.rates.mastery,null);assert.doesNotMatch(report.recommendations.join(' '),/El grupo cumplió/);assert.match(evaluationCsv([p]),/Evidencia insuficiente/);
});
test('invalid assignment dates do not crash the report or invent a start date',()=>{
 const p=personPlan(member,[{...assignments[0],created_at:'invalid'}],[],[],now);assert.equal(p.start,null);assert.equal(p.finished,false);
});
