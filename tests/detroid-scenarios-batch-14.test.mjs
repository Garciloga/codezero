import test from 'node:test';
import assert from 'node:assert/strict';
import {DETROID_AUTHORED_SCENARIOS} from '../lib/detroid/scenarios/index.ts';

// Editorial dilemma audit: every decision must be a real trade-off, not cosmetic.
// Polarity follows metric-semantics.ts: higher is better except risk.
const KEYS=['trust','capacity','budget','risk','evidence'];
const total=c=>Object.fromEntries(KEYS.map(k=>{
  const v=(c.delta[k]??0)+(c.later??[]).reduce((a,e)=>a+(e.delta[k]??0),0);
  return [k,k==='risk'?-v:v];
}));
const descendants=(s)=>{
  const byId=new Map(s.nodes.map(n=>[n.id,n])),memo=new Map();
  const walk=id=>{if(memo.has(id))return memo.get(id);const r=new Set([id]);memo.set(id,r);for(const c of byId.get(id).choices)for(const x of walk(c.next))r.add(x);return r;};
  return walk;
};

for(const s of DETROID_AUTHORED_SCENARIOS){
  test(`${s.id}: no cosmetic alternatives in any node`,()=>{
    for(const n of s.nodes){
      const sig=n.choices.map(c=>JSON.stringify([c.next,c.delta,c.later??[]]));
      assert.equal(new Set(sig).size,sig.length,`identical outcomes at ${n.id}`);
    }
  });
  test(`${s.id}: no option strictly dominates a sibling with the same next scene`,()=>{
    for(const n of s.nodes)for(const a of n.choices)for(const b of n.choices){
      if(a===b||a.next!==b.next)continue;
      const ta=total(a),tb=total(b);
      const dominated=KEYS.every(k=>ta[k]>=tb[k])&&KEYS.some(k=>ta[k]>tb[k]);
      assert.ok(!dominated,`${n.id}/${a.id} dominates ${b.id}`);
    }
  });
  test(`${s.id}: every deferred consequence can fire on the chosen path`,()=>{
    const reach=descendants(s);
    for(const n of s.nodes)for(const c of n.choices)for(const e of c.later??[])
      assert.ok(reach(c.next).has(e.at),`${n.id}/${c.id} later@${e.at} unreachable`);
  });
}

test('every candidate chapter carries at least three deferred consequences',()=>{
  for(const s of DETROID_AUTHORED_SCENARIOS.slice(1)){
    const n=s.nodes.flatMap(x=>x.choices).filter(c=>c.later?.length).length;
    assert.ok(n>=3,`${s.id} has ${n}`);
  }
});
