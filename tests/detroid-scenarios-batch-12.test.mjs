import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario,decide,replay,learnerView,companyName} from '../lib/detroid/engine.ts';
import {DETROID_STAGES,FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {DETROID_PUBLIC_CHAPTER_CATALOG} from '../lib/detroid/scenarios/public-catalog.ts';
import {
 DETROID_NARRATIVE_METRICS,DETROID_NARRATIVE_METRIC_POLICY,isDetroidNarrativeMetricKey
} from '../lib/detroid/scenarios/metric-semantics.ts';

/**
 * No database, application boot, credentials, editor dossiers, or authored
 * candidate imports. May run in a restricted offline Node TypeScript runtime.
 * This does NOT replace full candidate suites, typecheck or E2E.
 */
const command=(node,choice)=>({
 requestId:'smoke12-'+node,node,choice,
 reason:'Comparé las alternativas y los riesgos verificables en el caso.',
 confidence:70,assistance:'independent'
});
function sandboxPaths(){
 const paths=[];
 function visit(commands){
  const state=replay(FIRST_CHAPTER,commands);
  if(state.finished){paths.push({commands,state});return;}
  const scene=FIRST_CHAPTER.nodes.find(x=>x.id===state.node);
  assert.ok(scene);
  for(const choice of scene.choices)visit([...commands,command(scene.id,choice.id)]);
 }
 visit([]);return paths;
}

test('smoke12: sandbox scenario validates independently of the authored candidates',()=>{
 assert.doesNotThrow(()=>validateScenario(FIRST_CHAPTER));
 assert.equal(FIRST_CHAPTER.id,'account-in-risk');
 assert.equal(FIRST_CHAPTER.version,1);
});

test('smoke12: all reachable sandbox decisions terminate without pending effects',()=>{
 const paths=sandboxPaths();
 assert.ok(paths.length>=8);
 assert.ok(paths.every(x=>x.state.finished&&x.state.node==='close'&&x.state.pending.length===0));
 assert.ok(paths.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
 assert.ok(paths.some(x=>x.state.events.some(y=>y.triggered.length)));
 for(const p of paths)assert.deepEqual(replay(FIRST_CHAPTER,structuredClone(p.commands)),p.state);
});

test('smoke12: delayed consequence is applied once at the intended review',()=>{
 const one=command('request','promise');
 const two=command('commitment','check');
 const result=replay(FIRST_CHAPTER,[one,two]);
 assert.equal(result.node,'review');
 assert.deepEqual(result.events[1].triggered,['1-0']);
 assert.equal(result.pending.length,0);
 assert.deepEqual(
  {trust:result.metrics.trust,capacity:result.metrics.capacity,risk:result.metrics.risk},
  {trust:45,capacity:30,risk:35}
 );
});

test('smoke12: replay idempotency and wrong step, choice and confidence are rejected',()=>{
 const input=command('request','investigate');
 const first=decide(FIRST_CHAPTER,[],input);
 assert.deepEqual(decide(FIRST_CHAPTER,[input],input),first);
 assert.throws(()=>decide(FIRST_CHAPTER,[input],{...input,reason:'Intenté cambiar la justificación registrada.'}),/IDEMPOTENCY_CONFLICT/);
 assert.throws(()=>decide(FIRST_CHAPTER,[],command('unknown','none')),/STALE_DECISION/);
 assert.throws(()=>decide(FIRST_CHAPTER,[],command('request','none')),/INVALID_TRANSITION/);
 assert.throws(()=>decide(FIRST_CHAPTER,[],{...input,confidence:101}),/INVALID_COMMAND/);
});

test('smoke12: learnerView never reveals unvisited scene titles or future deltas',()=>{
 const view=learnerView(FIRST_CHAPTER,[]);
 assert.equal(view.node,FIRST_CHAPTER.start);
 assert.deepEqual(view.choices,FIRST_CHAPTER.nodes[0].choices.map(c=>({id:c.id,label:c.label})));
 const serialized=JSON.stringify(view);
 for(const unseen of FIRST_CHAPTER.nodes.slice(1))assert.ok(!serialized.includes(unseen.title));
 for(const key of ['pending','events','later','humanReview','editorial'])assert.ok(!Object.hasOwn(view,key));
});

test('smoke12: company aliases cannot inject controls or scripts into the case',()=>{
 assert.equal(companyName('  Empresa Ñ  '),'Empresa Ñ');
 for(const bad of ['','<script>','Linea\nDos','x'.repeat(81)])assert.throws(()=>companyName(bad),/INVALID_COMPANY_NAME/);
});

test('smoke12: 24 public titles match the original eight-stage chapter plan',()=>{
 assert.equal(DETROID_STAGES.length,8);
 assert.equal(DETROID_PUBLIC_CHAPTER_CATALOG.length,24);
 for(const [i,c] of DETROID_PUBLIC_CHAPTER_CATALOG.entries()){
  const stage=DETROID_STAGES[Math.floor(i/3)];
  assert.equal(c.chapterNumber,i+1);
  assert.equal(c.stageId,stage.id);
  assert.equal(c.stageTitle,stage.title);
  assert.equal(c.title,stage.chapters[i%3]);
  assert.equal(c.availability,i===0?'sandbox':'unreleased');
  assert.deepEqual(Object.keys(c).sort(),['availability','chapterNumber','locale','stageId','stageTitle','title'].sort());
 }
});

test('smoke12: metrics are signed fictitious balances, not grades or currency',()=>{
 const policy=DETROID_NARRATIVE_METRIC_POLICY;
 assert.equal(policy.bounds,'signed_unbounded');
 for(const key of ['percentage','normalizedTo100','grade','evaluatesPerson','grantsJobOrPromotion','awardsCredential','generatesRealMoney'])assert.equal(policy[key],false);
 assert.deepEqual(Object.keys(DETROID_NARRATIVE_METRICS).sort(),['capacity','trust','budget','risk','evidence'].sort());
});

test('smoke12: metric key validator excludes inherited or untrusted fields',()=>{
 for(const key of Object.keys(DETROID_NARRATIVE_METRICS))assert.equal(isDetroidNarrativeMetricKey(key),true);
 for(const key of ['__proto__','constructor','prototype','toString','score','salary'])assert.equal(isDetroidNarrativeMetricKey(key),false);
});
