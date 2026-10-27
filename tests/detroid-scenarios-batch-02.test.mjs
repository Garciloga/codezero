import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,learnerView,replay,validateScenario} from '../lib/detroid/engine.ts';
import {
  DETROID_BATCH_01_SCENARIOS,
  DETROID_BATCH_02_SCENARIOS,
  DETROID_AUTHORED_SCENARIOS,
  DETROID_CHAPTER_INVENTORY
} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_02_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
  node,choice,requestId:'batch02-'+node,
  reason:'Consideré hechos contradictorios, costes, riesgos y límites del caso.',
  confidence:65,assistance:'independent',
});

function routes(scenario){
  const terminals=[];
  const walk=(history)=>{
    const state=replay(scenario,history);
    if(state.finished){terminals.push({history,state});return;}
    const node=scenario.nodes.find(n=>n.id===state.node);
    assert.ok(node && !node.terminal,'valid intermediate node');
    for(const choice of node.choices)walk([...history,command(node.id,choice.id)]);
  };
  walk([]);
  return terminals;
}

test('inventory preserves chapter 1 and all twenty-three chapter candidates without server activation',()=>{
  assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
  assert.equal(DETROID_BATCH_01_SCENARIOS.length,3);
  assert.equal(DETROID_BATCH_02_SCENARIOS.length,3);
  assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
  assert.equal(DETROID_CHAPTER_INVENTORY.filter(c=>c.state==='active_sandbox').length,1);
  assert.equal(DETROID_CHAPTER_INVENTORY.filter(c=>c.state==='candidate_unwired').length,23);
  assert.equal(DETROID_CHAPTER_INVENTORY.filter(c=>c.state==='editorial_only').length,0);
  assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
  assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(4,7).map(c=>c.scenarioId),DETROID_BATCH_02_SCENARIOS.map(s=>s.id));
  assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(s=>s.id)).size,24);
});

const expectedRoutes=[396,408,360];
for(const [index,s] of DETROID_BATCH_02_SCENARIOS.entries()){
  const number=index+5,meta=DETROID_BATCH_02_EDITORIAL[index];
  test('chapter '+number+': every route reaches a terminal with stable replay and no pending effects',()=>{
    assert.doesNotThrow(()=>validateScenario(s));
    const complete=routes(s);
    assert.equal(complete.length,expectedRoutes[index],'route inventory changed: inspect editorial consequences');
    assert.ok(complete.every(x=>x.state.finished && x.state.pending.length===0));
    assert.ok(complete.every(x=>x.state.events.length>=6 && x.state.events.length<=9));
    assert.ok(complete.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
    assert.ok(complete.every(x=>JSON.stringify(replay(s,structuredClone(x.history)))===JSON.stringify(x.state)));
    assert.equal(new Set(complete.map(x=>x.state.node)).size,2);
    assert.ok(new Set(complete.map(x=>JSON.stringify(x.state.metrics))).size>20,'meaningful tradeoffs');
  });

  test('chapter '+number+': effects are triggered at the declared later node, once',()=>{
    const complete=routes(s);
    const deferred=complete.filter(({state})=>state.events.some(e=>e.triggered.length));
    assert.ok(deferred.length>0);
    for(const {history,state} of complete){
      const scheduled=new Map();
      history.forEach((cmd,i)=>{
        const scene=s.nodes.find(n=>n.id===cmd.node);
        const choice=scene.choices.find(c=>c.id===cmd.choice);
        for(const [j,effect] of (choice.later??[]).entries())scheduled.set((i+1)+'-'+j,effect.at);
      });
      const found=[];
      for(const event of state.events){
        for(const key of event.triggered){
          assert.equal(scheduled.get(key),s.nodes.find(n=>n.id===event.node).choices.find(c=>c.id===event.choice).next);
          found.push(key);
        }
      }
      assert.equal(new Set(found).size,found.length);
      assert.equal(found.length,scheduled.size,'all scheduled effects must trigger by completion');
    }
  });

  test('chapter '+number+': idempotency, input immutability and illegal transitions',()=>{
    const before=JSON.stringify(s);
    const root=s.nodes.find(n=>n.id===s.start);
    const first=command(root.id,root.choices[0].id);
    const after=decide(s,[],first);
    assert.deepEqual(decide(s,[first],first),after);
    assert.throws(()=>decide(s,[first],{...first,reason:'Se modificó la justificación de una solicitud ya aplicada.'}),/IDEMPOTENCY_CONFLICT/);
    assert.throws(()=>decide(s,[],command('unknown','invalid')),/STALE_DECISION/);
    assert.throws(()=>decide(s,[],command(root.id,'nonexistent')),/INVALID_TRANSITION/);
    assert.throws(()=>decide(s,[],{...first,confidence:101}),/INVALID_COMMAND/);
    assert.equal(JSON.stringify(s),before);
  });

  test('chapter '+number+': the safe view hides all future titles, deltas, effects and editor-only information',()=>{
    const view=learnerView(s,[]);
    const root=s.nodes.find(n=>n.id===s.start);
    assert.deepEqual(view.choices,root.choices.map(c=>({id:c.id,label:c.label})));
    for(const key of ['pending','later','rubric','editorial','competencyLevel','humanReview']){
      assert.ok(!Object.hasOwn(view,key));
    }
    for(const unseen of s.nodes.filter(n=>n.id!==s.start)){
      assert.ok(!JSON.stringify(view).includes(unseen.title),'future narrative disclosed');
    }
    const first=command(s.start,root.choices[0].id);
    const progressed=learnerView(s,[first]);
    assert.equal(progressed.node,root.choices[0].next);
    assert.equal(progressed.decisions,1);
    assert.ok(!Object.hasOwn(progressed,'pending'));
  });

  test('chapter '+number+': all node references and editor reviews are present; locales marked accurately',()=>{
    assert.equal(meta.chapterNumber,number);
    assert.equal(meta.locale,'es');
    assert.deepEqual(meta.missingLocales,['en','pt','fr']);
    assert.equal(meta.company.fictional,true);
    assert.ok(meta.actors.length>=4);
    assert.ok(meta.information.uncertainAtStart.length>=3);
    assert.ok(meta.role.competencyKeys.length>=4);
    assert.equal(meta.humanReview.questions.length,4);
    const nodes=new Map(s.nodes.map(n=>[n.id,n]));
    assert.equal(nodes.size,s.nodes.length);
    const notes=new Map(meta.decisionNotes.map(n=>[n.nodeId,n]));
    const ends=new Map(meta.terminalNotes.map(n=>[n.nodeId,n]));
    assert.equal(notes.size,s.nodes.filter(n=>!n.terminal).length);
    assert.equal(ends.size,s.nodes.filter(n=>n.terminal).length);
    for(const node of s.nodes){
      if(node.terminal){assert.equal(node.choices.length,0);assert.ok(ends.has(node.id));}
      else {assert.ok(notes.has(node.id));assert.ok(node.choices.length>=2);}
      for(const c of node.choices){
        assert.ok(nodes.has(c.next));
        assert.ok(c.label.length>30);
        for(const k of Object.keys(c.delta))assert.ok(Object.hasOwn(s.initial,k));
        for(const effect of c.later??[]){
          assert.ok(nodes.has(effect.at));
          for(const k of Object.keys(effect.delta))assert.ok(Object.hasOwn(s.initial,k));
        }
      }
    }
    assert.ok(!Object.hasOwn(s,'competencyLevel'));
    assert.ok(!Object.hasOwn(s,'certification'));
  });

  test('chapter '+number+': validator refuses cycles, unreachable nodes, unknown metrics and delayed targets',()=>{
    const clone=()=>structuredClone(s);
    const loop=clone();loop.nodes.find(n=>n.id===s.start).choices[0].next=s.start;
    assert.throws(()=>validateScenario(loop),/SCENARIO_CYCLE/);
    const unreachable=clone();unreachable.nodes.push({id:'unreachable-case',title:'Huérfano',terminal:true,choices:[]});
    assert.throws(()=>validateScenario(unreachable),/UNREACHABLE_NODE/);
    const metric=clone();metric.nodes.find(n=>n.id===s.start).choices[0].delta={novel:4};
    assert.throws(()=>validateScenario(metric),/INVALID_METRICS/);
    const late=clone();late.nodes.find(n=>n.id===s.start).choices[0].later=[{at:'missing-stage',delta:{trust:5}}];
    assert.throws(()=>validateScenario(late),/INVALID_EFFECT/);
  });
}

test('causal intervention examples keep divergent ends without declaring a superior learner',()=>{
  const scenarios=DETROID_BATCH_02_SCENARIOS;
  for(const s of scenarios){
    const all=routes(s);
    const a=all.find(x=>x.state.node===s.nodes.at(-2).id);
    const b=all.find(x=>x.state.node===s.nodes.at(-1).id);
    assert.ok(a && b);
    assert.notEqual(a.state.node,b.state.node);
    assert.equal(a.state.scenario,s.id);
    assert.equal(b.state.scenario,s.id);
    for(const forbidden of ['score','competencyLevel','jobFit','certificate']){
      assert.ok(!Object.hasOwn(a.state,forbidden));
      assert.ok(!Object.hasOwn(b.state,forbidden));
    }
  }
});

test('editorial chapters are not embedded into the lean learner scenario catalog',()=>{
  assert.deepEqual(DETROID_BATCH_02_EDITORIAL.map(x=>x.chapterNumber),[5,6,7]);
  assert.ok(DETROID_BATCH_02_EDITORIAL.every(x=>x.humanReview.limitations.length>40));
  for(const scenario of DETROID_BATCH_02_SCENARIOS){
    assert.ok(!Object.hasOwn(scenario,'editorial'));
    assert.ok(!Object.hasOwn(scenario,'humanReview'));
    assert.ok(!Object.hasOwn(scenario,'actors'));
  }
});
