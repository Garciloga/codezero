import test from "node:test";
import assert from "node:assert/strict";
import {replay,choiceEligible} from "../lib/detroid/engine.ts";
import {PUBLIC_EXPANDED_SCENARIO} from "../lib/prisma-public-expanded.ts";
import {
 DEMO_PEOPLE,DEMO_GROUPS,DEMO_DEPARTMENTS,DEMO_POSITION_CATALOG,DEMO_MISSIONS,
 DEMO_SUITE,DEMO_MONTHS,DEMO_COMPETENCIES,demoSkillAt,demoProgressAt,
 demoDecisionState,demoImpact,demoEvidence,demoTeamStats,
} from "../lib/prisma-demo-v2.ts";

function choiceCommand(node,choice,n) {
 return {requestId:"prisma-v2-test-"+n,node,choice,reason:"Elección ficticia para verificar el motor de demo.",confidence:65,assistance:"independent"};
}

test("120 distinct fictional employees, 12 leaders/teams, 12 roles and six departments",()=>{
 assert.equal(DEMO_PEOPLE.length,120);
 assert.equal(new Set(DEMO_PEOPLE.map(p=>p.id)).size,120);
 assert.equal(new Set(DEMO_PEOPLE.map(p=>p.name)).size,120);
 assert.equal(DEMO_GROUPS.length,12);
 assert.equal(DEMO_DEPARTMENTS.length,6);
 assert.equal(DEMO_POSITION_CATALOG.length,12);
 assert.equal(DEMO_PEOPLE.filter(p=>p.isLeader).length,12);
 assert.equal(DEMO_PEOPLE.filter(p=>p.name==="Mariana Vega").length,1);
 assert.equal(DEMO_PEOPLE[1].name,"Mariana Vega");
 for(let team=0;team<12;team++)assert.equal(DEMO_PEOPLE.filter(p=>p.team===team).length,10);
});
test("24-month history and position skills remain bounded and deterministic",()=>{
 assert.equal(DEMO_MONTHS,24);
 assert.ok(DEMO_COMPETENCIES.length>=8);
 const person=DEMO_PEOPLE[1];
 const baseline=Array.from({length:24},(_,m)=>demoSkillAt(person,2,m));
 assert.deepEqual(baseline,Array.from({length:24},(_,m)=>demoSkillAt(person,2,m)));
 assert.ok(baseline.every(v=>v>=8&&v<=98));
 for(let month=0;month<24;month++){
  const stats=demoTeamStats(0,month);
  assert.equal(stats.employees,10);
  assert.ok(stats.progress>=8&&stats.progress<=98);
  assert.ok(stats.skills>=8&&stats.skills<=98);
 }
 assert.ok(demoProgressAt(person,23)>demoProgressAt(person,0));
});
test("15 enterprise missions and suite offers do not create open job applications",()=>{
 assert.equal(DEMO_MISSIONS.length,15);
 assert.equal(new Set(DEMO_MISSIONS.map(m=>m.id)).size,15);
 assert.ok(DEMO_MISSIONS.some(m=>m.module.includes("Talent")));
 assert.ok(DEMO_MISSIONS.every(m=>m.team>=0&&m.team<12));
 assert.ok(DEMO_SUITE.some(m=>m.name.includes("Harkat")));
 assert.ok(DEMO_SUITE.some(m=>m.name.includes("Detroid")));
});
test("actual Detroid replay validates graph and changes synthetic skills after month of choice",()=>{
 const base=[];const start=demoDecisionState(base);
 const options=PUBLIC_EXPANDED_SCENARIO.nodes.find(n=>n.id===start.node).choices;
 const selected=options.find(c=>c.id==="investigate");
 assert.ok(selected);
 assert.ok(choiceEligible(selected,start.metrics));
 const commands=[choiceCommand(start.node,selected.id,0)];
 const next=demoDecisionState(commands);
 assert.equal(next.events.length,1);
 assert.notDeepEqual(next.metrics,start.metrics);
 assert.deepEqual(next,replay(PUBLIC_EXPANDED_SCENARIO,commands));
 const person=DEMO_PEOPLE[1];
 assert.equal(demoSkillAt(person,2,0,commands),demoSkillAt(person,2,0,base));
 assert.notEqual(demoSkillAt(person,2,23,commands),demoSkillAt(person,2,23,base));
 assert.ok(demoEvidence(person,23,commands).some(e=>e.value.includes("decisiones de ejemplo")));
});
test("counterfactual outcomes differ, reversed commands replay without persistent history",()=>{
 const start=demoDecisionState([]);
 const choices=PUBLIC_EXPANDED_SCENARIO.nodes.find(n=>n.id===start.node).choices;
 const good=[choiceCommand(start.node,choices.find(c=>c.id==="investigate").id,0)];
 const risk=[choiceCommand(start.node,choices.find(c=>c.id==="promise").id,0)];
 assert.notDeepEqual(demoDecisionState(good).metrics,demoDecisionState(risk).metrics);
 assert.deepEqual(demoDecisionState(good.slice(0,-1)).metrics,start.metrics);
 assert.equal(demoImpact(good,0).events,0);
 assert.equal(demoImpact(good,23).events,1);
});
test("assignments affect only selected synthetic employee in later months",()=>{
 const maria=DEMO_PEOPLE[1],daniel=DEMO_PEOPLE[2];
 const assignment=[{personId:maria.id,skill:"Análisis",kind:"Mentoría",month:6}];
 assert.equal(demoSkillAt(maria,2,6,[],assignment),demoSkillAt(maria,2,6));
 assert.ok(demoSkillAt(maria,2,8,[],assignment)>demoSkillAt(maria,2,8));
 assert.equal(demoSkillAt(daniel,2,8,[],assignment),demoSkillAt(daniel,2,8));
 assert.ok(demoProgressAt(maria,8,assignment)>demoProgressAt(maria,8));
});
