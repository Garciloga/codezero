import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCorporateParticipantDecisionMap} from '../lib/detroid/team-decision-map.ts';

const A='person_alice', B='person_bob';
const scenario={id:'enterprise',version:1,start:'p1',initial:{trust:0},nodes:[
  {id:'p1',title:'Alice scenario step 1',choices:[
    {id:'a1',label:'Alice actual 1',next:'p2',delta:{trust:1},later:[{at:'p4',delta:{trust:2}}]},
    {id:'alt1',label:'SECRET_ALT_ONE',next:'off1',delta:{trust:0}},
  ]},
  {id:'p2',title:'SECRET_OTHER_EMPLOYEE_SCENE',choices:[
    {id:'b1',label:'SECRET_BOB_CHOICE',next:'p3',delta:{trust:1}},
    {id:'b2',label:'SECRET_BOB_ALT',next:'off2',delta:{trust:1}},
  ]},
  {id:'p3',title:'Alice scenario step 3',choices:[
    {id:'a3',label:'Alice actual 3',next:'p4',delta:{trust:1}},
    {id:'alt3',label:'SECRET_ALT_THREE',next:'off3',delta:{trust:0}},
  ]},
  {id:'p4',title:'Finish',terminal:true,choices:[]},
  ...[1,2,3].map(n=>({id:'off'+n,title:'SECRET_UNVISITED_'+n,terminal:true,choices:[]})),
]};
const commands=[
  {userId:A,command:{requestId:'req_1',node:'p1',choice:'a1',reason:'A validated sample reason.',confidence:55,assistance:'independent'}},
  {userId:B,command:{requestId:'req_2',node:'p2',choice:'b1',reason:'Another sample reason.',confidence:70,assistance:'guided'}},
  {userId:A,command:{requestId:'req_3',node:'p3',choice:'a3',reason:'A third sample reason.',confidence:85,assistance:'independent'}},
];
const audit=[
  {action:'create',requestId:'created',actorId:'manager',at:'2026-03-01T10:00:00Z'},
  {action:'decide',requestId:'req_1',actorId:A,at:'2026-04-10T10:00:00Z'},
  {action:'decide',requestId:'req_2',actorId:B,at:'2026-05-10T10:00:00Z'},
  {action:'decide',requestId:'req_3',actorId:A,at:'2026-06-10T10:00:00Z'},
];
const project=()=>projectCorporateParticipantDecisionMap({
  scenario,decisions:commands,audit,memberId:A,memberLabel:'Persona A',
});

test('corporate participant sees only own two actual decisions, even when team turns intervene',()=>{
  const view=project();
  assert.equal(view.source,'authorized_corporate_map_v1');
  assert.deepEqual(view.months,['2026-04','2026-06']);
  assert.equal(view.decisions,2);
  assert.equal(view.silhouettes.length,2);
  assert.equal(view.realEdges.filter(x=>x.kind==='chronological').length,1);
  assert.deepEqual(view.realNodes[1].observedCauseSequences,[1]);
  assert.deepEqual(view.realNodes.map(n=>n.choice),['Alice actual 1','Alice actual 3']);
  const json=JSON.stringify(view);
  assert.doesNotMatch(json,/SECRET_|person_alice|person_bob|confidence|assistance|requestId|before|after|delta|"scenario"\s*:|"commands"\s*:/);
});

test('corporate projection rejects audit attribution and timestamp tampering',()=>{
  assert.throws(()=>projectCorporateParticipantDecisionMap({
    scenario,decisions:commands,audit:audit.map(a=>a.requestId==='req_2'?{...a,actorId:A}:a),
    memberId:A,memberLabel:'Persona A',
  }),/INVALID_TEAM_MAP_AUDIT/);
  assert.throws(()=>projectCorporateParticipantDecisionMap({
    scenario,decisions:commands,audit:audit.slice(0,-1),
    memberId:A,memberLabel:'Persona A',
  }),/INVALID_TEAM_MAP_AUDIT/);
});
