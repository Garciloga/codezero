import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEMO_CAUSAL_PHASES, DEMO_CAUSAL_DOMAINS, DEMO_CAUSAL_NODES,
  DEMO_CAUSAL_EDGES, DEMO_CAUSAL_CHOICES, demoCausalSignals,
  demoNextLane, demoRouteNodes,
} from "../lib/client-demo-causal-mesh.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("PRISMA private demonstration has an extensive directed 12-month, 7-domain graph",()=>{
  assert.equal(DEMO_CAUSAL_PHASES.length,12);
  assert.equal(DEMO_CAUSAL_DOMAINS.length,7);
  assert.equal(DEMO_CAUSAL_NODES.length,84);
  assert.equal(DEMO_CAUSAL_EDGES.length,357);
  assert.equal(new Set(DEMO_CAUSAL_NODES.map(node=>node.id)).size,84);
  assert.equal(new Set(DEMO_CAUSAL_EDGES.map(edge=>edge.id)).size,357);
  const ids=new Set(DEMO_CAUSAL_NODES.map(node=>node.id));
  const byId=new Map(DEMO_CAUSAL_NODES.map(node=>[node.id,node]));
  for(const edge of DEMO_CAUSAL_EDGES){
    assert.ok(ids.has(edge.from),edge.from);
    assert.ok(ids.has(edge.to),edge.to);
    const delta=byId.get(edge.to).phase-byId.get(edge.from).phase;
    assert.equal(delta,edge.kind==="inmediata"?1:3);
  }
  assert.equal(DEMO_CAUSAL_EDGES.filter(edge=>edge.kind==="diferida").length,126);
  assert.ok(DEMO_CAUSAL_EDGES.some(edge=>byId.get(edge.to).lane!==byId.get(edge.from).lane));
});

test("all strategy choices navigate valid branches without losing history",()=>{
  for(let start=0;start<7;start++){
    for(const strategy of DEMO_CAUSAL_CHOICES){
      let lane=start;const history=[];
      for(let phase=0;phase<12;phase++){
        history.push({phase,lane,choice:strategy.id});
        lane=demoNextLane(lane,strategy.id);
        const actual=demoRouteNodes(start,history);
        assert.equal(actual.length,Math.min(phase+2,12));
        assert.ok(actual.every(id=>DEMO_CAUSAL_NODES.some(node=>node.id===id)));
      }
    }
  }
});

test("earlier decisions create delayed differences three chapters later while signals remain bounded",()=>{
  const good=[
    {phase:0,lane:0,choice:"investigar"},
    {phase:1,lane:0,choice:"coordinar"},
    {phase:2,lane:1,choice:"coordinar"},
    {phase:3,lane:2,choice:"investigar"},
  ];
  const another=[
    {phase:0,lane:0,choice:"escalar"},
    {phase:1,lane:2,choice:"coordinar"},
    {phase:2,lane:3,choice:"coordinar"},
    {phase:3,lane:4,choice:"investigar"},
  ];
  const a=demoCausalSignals(good),b=demoCausalSignals(another);
  assert.notDeepEqual(a,b);
  for(const x of [a,b])for(const value of Object.values(x))assert.ok(value>=0&&value<=100);
  assert.throws(()=>demoRouteNodes(0,[{phase:0,lane:6,choice:"investigar"}]),/INVALID_HISTORY/);
});

test("suite presentation reuses published commercial catalogue and no headhunting job board",()=>{
  const catalog=read("lib/public-suite.ts"), showcase=read("app/components/client-demo-suite-showcase.tsx");
  const enterprise=read("app/components/client-demo-enterprise.tsx");
  const journey=read("app/components/client-demo-experience.tsx");
  const privatePage=read("app/(public)/demo/cliente/[id]/[signature]/page.tsx");
  assert.match(showcase,/SUITE_SOLUTIONS/);
  assert.match(showcase,/TALENT_SERVICES/);
  assert.match(showcase,/Harkat · operaciones comerciales/);
  assert.match(showcase,/sin bolsa de trabajo/);
  assert.match(showcase,/Cinco historias/);
  assert.match(catalog,/export const SUITE_SOLUTIONS/);
  assert.match(enterprise,/ClientDemoSuiteShowcase/);
  assert.match(enterprise,/ClientDemoCausalNetwork/);
  assert.match(enterprise,/onSignalsChange=\{setCausalImpact\}/);
  assert.match(enterprise,/Consecuencias de PRISMA · escenario interactivo/);
  assert.match(enterprise,/initialFocus==="suite"\?"soluciones"/);
  assert.match(journey,/<ClientDemoEnterprise initialFocus=\{focus\} guided=\{guided\}\/>/);
  assert.match(privatePage,/validateClientDemoLink\(id, signature\)/);
  assert.match(privatePage,/claim_client_demo_visit/);
});

test("new private-demo components are entirely synthetic and respect responsive themes",()=>{
  const network=read("app/components/client-demo-causal-network.tsx");
  const showcase=read("app/components/client-demo-suite-showcase.tsx");
  const css=read("app/components/client-demo-causal-network.module.css");
  const suiteCss=read("app/components/client-demo-suite-showcase.module.css");
  for(const source of [network,showcase]){
    assert.doesNotMatch(source,/\bfetch\s*\(|\bsupabase\b|axios\.|XMLHttpRequest|sendBeacon|localStorage|sessionStorage/i);
  }
  assert.match(network,/DEMO_CAUSAL_EDGES\.map/);
  assert.match(network,/onMonthChange/);
  assert.match(network,/aria-pressed/);
  assert.match(network,/onChoice/);
  assert.match(css,/@media\(max-width:540px\)/);
  assert.match(suiteCss,/@media\(max-width:740px\)/);
  for(const source of [css,suiteCss])assert.match(source,/var\(--text\)/);
});
