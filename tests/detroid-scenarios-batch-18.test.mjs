import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decide} from '../lib/detroid/engine.ts';
import {DETROID_AUTHORED_SCENARIOS} from '../lib/detroid/scenarios/index.ts';
import {DETROID_ENDING_GATES,allowedChoiceIds} from '../lib/detroid/scenarios/ending-gates.ts';

const cmd=(node,choice,i)=>({requestId:`r-${i}`,node,choice,reason:'Razon de prueba suficiente',confidence:50,assistance:'independent'});
// Every arrival at the gated decision node, via the real engine, tagged by opening choice.
function arrivals(s,gate){
  const out=[];
  const walk=(cmds,state)=>{
    if(state.node===gate.decisionNode){out.push({state,opening:cmds[0]?.choice});return;}
    if(state.finished)return;
    for(const c of s.nodes.find(n=>n.id===state.node).choices){
      const next=[...cmds,cmd(state.node,c.id,cmds.length)];
      walk(next,decide(s,cmds,next.at(-1)));
    }
  };
  walk([],{node:s.start,finished:false,metrics:s.initial});
  return out;
}

test('every candidate chapter 02-24 has exactly one ending gate',()=>{
  assert.deepEqual(Object.keys(DETROID_ENDING_GATES).sort(),DETROID_AUTHORED_SCENARIOS.slice(1).map(s=>s.id).sort());
});

for(const s of DETROID_AUTHORED_SCENARIOS.slice(1)){
  const gate=DETROID_ENDING_GATES[s.id];
  test(`${s.id}: gate references the real final decision and its two endings`,()=>{
    const node=s.nodes.find(n=>n.id===gate.decisionNode);
    assert.ok(node);
    const targets=node.choices.map(c=>c.next);
    assert.ok(targets.includes(gate.strongEnding)&&targets.includes(gate.fallbackEnding));
    for(const t of [gate.strongEnding,gate.fallbackEnding])assert.ok(s.nodes.find(n=>n.id===t).terminal);
    if(gate.shortcutStartChoice)assert.ok(s.nodes.find(n=>n.id===s.start).choices.some(c=>c.id===gate.shortcutStartChoice));
  });
  test(`${s.id}: fallback always open, strong ending earned on some paths and denied on others`,()=>{
    const all=arrivals(s,gate);
    let earned=0,denied=0;
    for(const {state} of all){
      const ids=allowedChoiceIds(s,state);
      const node=s.nodes.find(n=>n.id===gate.decisionNode);
      assert.ok(ids.some(id=>node.choices.find(c=>c.id===id).next===gate.fallbackEnding),'no dead end');
      ids.some(id=>node.choices.find(c=>c.id===id).next===gate.strongEnding)?earned++:denied++;
    }
    assert.ok(earned>0&&denied>0,`earned ${earned} denied ${denied}`);
  });
  if(gate.shortcutStartChoice)test(`${s.id}: opening shortcut earns the strong ending less often than careful openings`,()=>{
    const rate=list=>list.filter(a=>a.state.metrics.evidence>=gate.minEvidence).length/list.length;
    const all=arrivals(s,gate);
    const shortcut=all.filter(a=>a.opening===gate.shortcutStartChoice);
    const careful=all.filter(a=>a.opening!==gate.shortcutStartChoice);
    assert.ok(rate(shortcut)<rate(careful)-0.2,`shortcut ${rate(shortcut)} careful ${rate(careful)}`);
  });
}

test('allowedChoiceIds leaves non-gated nodes and chapter 1 untouched',()=>{
  const [first,ch2]=DETROID_AUTHORED_SCENARIOS;
  const st={node:first.start,metrics:first.initial};
  assert.deepEqual(allowedChoiceIds(first,st),first.nodes[0].choices.map(c=>c.id));
  assert.deepEqual(allowedChoiceIds(ch2,{node:ch2.start,metrics:ch2.initial}),ch2.nodes.find(n=>n.id===ch2.start).choices.map(c=>c.id));
});

test('ending gates are not wired into the engine or runtime registry',()=>{
  for(const f of ['lib/detroid/engine.ts','lib/detroid/server.ts','lib/detroid/scenarios/index.ts'])
    assert.doesNotMatch(readFileSync(f,'utf8'),/ending-gates/);
});
