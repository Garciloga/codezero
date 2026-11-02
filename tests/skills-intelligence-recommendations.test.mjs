import test from 'node:test';
import assert from 'node:assert/strict';
import {teamRecommendations,teamImpactSummary} from '../lib/skills-intelligence/recommendations.ts';
const report=(other={})=>({month:'2026-11',rows:[{user_id:'private'}],completed:4,overdue:0,goalsMet:1,goalsOverdue:0,competencies:[],...other});
test('never fabricates ratings when evidence is missing',()=>{
 const actions=teamRecommendations(report());
 assert.deepEqual(actions.map(a=>a.id),['insufficient-evidence']);
 assert.equal(teamImpactSummary(report()).supportedCompetencies,0);
});
test('does not expose member identifiers or raw private decisions',()=>{
 const actions=teamRecommendations(report({rows:[{user_id:'sensitive-user',private_decisions:'secret'}],competencies:[{key:'communication',name:'Comunicación',average:2.5,change:null}]}));
 assert.equal(actions[0].id,'competency:communication');
 assert.equal(JSON.stringify(actions).includes('sensitive-user'),false);
 assert.equal(JSON.stringify(actions).includes('secret'),false);
});
test('prioritizes overdue work and goals before learning suggestions',()=>{
 const a=teamRecommendations(report({overdue:2,goalsOverdue:1,competencies:[{key:'diagnosis',name:'Diagnóstico',average:2,change:0}]}));
 assert.deepEqual(a.map(x=>x.id),['overdue','goals','competency:diagnosis']);
});
test('reports only supported finite 0..4 competency aggregates',()=>{
 const a=report({competencies:[{key:'data',name:'Datos',average:NaN,change:null},{key:'technical',name:'Técnico',average:5,change:null},{key:'communication',name:'Comunicación',average:3.8,change:null}]});
 assert.equal(teamImpactSummary(a).supportedCompetencies,1);
 assert.equal(teamRecommendations(a)[0].id,'keep-going');
});
test('does not make performance or promotion predictions from changing averages',()=>{
 const a=teamRecommendations(report({competencies:[{key:'planning',name:'Planeación',average:2.8,change:-0.3}]}));
 assert.deepEqual(a.map(x=>x.id),['competency:planning','trend:planning']);
 assert.ok(a.every(x=>!/ascenso|promover|despedir|rendimiento laboral/i.test(x.suggestedAction)));
});
test('empty scope does not display a negative employee finding',()=>{
 const actions=teamRecommendations(report({rows:[],overdue:20}));
 assert.equal(actions.length,1);
 assert.equal(actions[0].id,'scope');
});
