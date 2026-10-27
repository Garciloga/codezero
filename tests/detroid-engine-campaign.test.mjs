import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceCase} from '../lib/detroid/f1-reference-case.ts';
import {viewF1} from '../lib/detroid/f1-professional-simulation.ts';
import {validateF1Campaign,replayF1Campaign,viewF1Campaign,debriefF1Campaign} from '../lib/detroid/f1-campaign-replay.ts';
import {DETROID_STAGES} from '../lib/detroid/campaign.ts';
import {auditF1Scenario,auditF1ScenarioPartitions} from '../lib/detroid/f1-scenario-audit.ts';

// Transport-free fixtures only. These are not new playable/catalogued chapters.
function chapter(id){
 const c=referenceCase();
 c.scenario={id:'fixture-'+id,version:1,start:'request',initial:{trust:50,capacity:60},nodes:[
  {id:'request',title:'Decisión de fixture',choices:[
   {id:'steady',label:'Reservar capacidad',next:'close',delta:{trust:5,capacity:-5}},
   {id:'fast',label:'Asumir un compromiso',next:'close',delta:{trust:-5,capacity:-10}},
  ]},{id:'close',title:'Cierre de fixture',terminal:true,choices:[]},
 ]};
 c.resources={customer_time:4,finance_time:4,support_time:4,direction_time:4};
 c.information=[{id:'fact',title:'Consultar',content:'Hecho local de este capítulo.',actor:'customer',at:['request'],cost:1}];
 c.rules=['steady','fast'].map(choice=>({node:'request',choice,requires:[],spend:{support_time:1}}));
 c.rubric=c.rubric.slice(0,1);c.metricBounds={capacity:{min:0,max:100}};
 return {id,stage:'understand',case:c,carryMetrics:['trust','capacity'],carryResources:['support_time']};
}
function fixture(){
 const chapters=['one','two','three'].map(chapter);chapters[0].carryMetrics=[];chapters[0].carryResources=[];
 return {id:'fixture-campaign',version:1,chapters,effects:[
  {id:'early',fromChapter:'one',node:'request',choice:'steady',atChapter:'two',delta:{capacity:-2}},
  {id:'late',fromChapter:'one',node:'request',choice:'fast',atChapter:'three',delta:{trust:-7}},
 ]};
}
const envelope=(definition,actions=[])=>({campaignId:definition.id,campaignVersion:definition.version,company:' Empresa Álamo ',actions});
const step=(chapter,choice='steady',patch={})=>({kind:'chapter_action',chapter,action:{kind:'decide',command:{requestId:chapter+'-decision',node:'request',choice,reason:'Justifico la decisión con sus riesgos y la alternativa.',confidence:70,assistance:'independent'},reasoning:{usedInformation:[],assumptions:'La información disponible podría ser parcial.',rejectedAlternative:choice==='steady'?'fast':'steady',opportunityCost:'Dedicar capacidad retrasa otros compromisos.',expectedOutcome:'Cumplir el compromiso acordado.',verification:'Comprobar resultado y acordar revisión.',...patch}}});
const next=(chapter)=>({kind:'continue',requestId:'open-'+chapter,chapter});
const query=(chapter)=>({kind:'chapter_action',chapter,action:{kind:'consult',requestId:chapter+'-query',node:'request',information:'fact'}});
const full=(definition,choices=['steady','steady','steady'])=>envelope(definition,[step('one',choices[0]),next('two'),step('two',choices[1]),next('three'),step('three',choices[2])]);

test('campaign validates sequential stages and rebuilds explicit inherited metrics/resources',()=>{
 const d=fixture();validateF1Campaign(d);
 const input=full(d),r=replayF1Campaign(d,input);
 assert.equal(r.finished,true);assert.deepEqual(r.progress,{done:3,total:3,percent:100});
 assert.deepEqual(r.chapters[1].definition.scenario.initial,{trust:55,capacity:53});
 assert.deepEqual(r.chapters[2].result.state.metrics,{trust:65,capacity:43});
 assert.equal(r.chapters[2].result.resources.support_time,1);
 assert.deepEqual(debriefF1Campaign(d,input).chapters[1].initialMetrics,{trust:55,capacity:53});
 assert.equal(debriefF1Campaign(d,input).grantsIndependentEvidence,false);
});
test('all eight complete routes and every partial prefix resume deterministically',()=>{
 const d=fixture();let routes=0;
 for(const a of ['steady','fast'])for(const b of ['steady','fast'])for(const c of ['steady','fast']){
  const input=full(d,[a,b,c]);
  for(let size=0;size<=input.actions.length;size++){
   const prefix={...input,actions:input.actions.slice(0,size)},copy=structuredClone({d,prefix});
   assert.deepEqual(replayF1Campaign(d,prefix),replayF1Campaign(copy.d,copy.prefix));
  }
  const result=replayF1Campaign(d,input);assert.ok(result.finished);assert.equal(result.pending.length,0);routes++;
 }
 assert.equal(routes,8);
});
test('effects skipping a chapter appear only at their target with original decision cause',()=>{
 const d=fixture(),input=envelope(d,[step('one','fast'),next('two')]);
 const waiting=replayF1Campaign(d,input);
 assert.equal(waiting.pending.length,1);assert.equal(waiting.observedEffects.length,0);
 const early=JSON.stringify(viewF1Campaign(d,input));
 for(const hidden of ['"late"','"three"','"pending"','"rubric"','"effects"','"requestId"'])assert.ok(!early.includes(hidden));
 input.actions.push(step('two'),next('three'));
 const observed=replayF1Campaign(d,input);
 assert.equal(observed.pending.length,0);assert.equal(observed.observedEffects.length,1);
 const effect=observed.observedEffects[0];
 assert.deepEqual(effect,{key:'late',causeChapter:'one',causeSequence:1,observedChapter:'three',delta:{trust:-7},before:{trust:50,capacity:45},after:{trust:43,capacity:45}});
 assert.equal(viewF1Campaign(d,input).observedEffects[0].causeChapter,'one');
});
test('consultation, chapter transition and historical decision retries do not repeat costs or delayed effects',()=>{
 const d=fixture(),input=envelope(d,[query('one'),step('one'),next('two'),step('two'),next('three'),step('three')]);
 const original=replayF1Campaign(d,input);
 for(const retry of input.actions){
  const repeated=replayF1Campaign(d,{...input,actions:[...input.actions,structuredClone(retry)]});
  assert.deepEqual(repeated,original);
 }
 const changed=step('one');changed.action.reasoning.verification='Cambio mi comprobación original.';
 assert.throws(()=>replayF1Campaign(d,{...input,actions:[...input.actions,changed]}),/IDEMPOTENCY_CONFLICT/);
 assert.throws(()=>replayF1Campaign(d,envelope(d,[query('one'),{kind:'rename',requestId:'one-query',company:'Otra'}])),/IDEMPOTENCY_CONFLICT/);
});
test('chapter-local knowledge is not transferred and unlisted metrics/resources reset explicitly',()=>{
 const d=fixture();d.chapters[1].carryMetrics=[];d.chapters[1].carryResources=[];
 const actions=[query('one'),step('one'),next('two')],input=envelope(d,actions);
 const r=replayF1Campaign(d,input);
 assert.deepEqual(r.chapters[1].result.state.metrics,{trust:50,capacity:58});
 assert.equal(r.chapters[1].result.resources.support_time,4);assert.deepEqual(r.chapters[1].result.knownInformation,[]);
 assert.throws(()=>replayF1Campaign(d,envelope(d,[...actions,step('two','steady',{usedInformation:['fact']})])),/F1_UNCONSULTED_INFORMATION/);
});
test('continuation rejects incomplete, skipped, old or post-final chapters and wrong versions',()=>{
 const d=fixture();
 for(const actions of [[next('two')],[step('one'),next('three')],[step('one'),next('two'),next('one')]])assert.throws(()=>replayF1Campaign(d,envelope(d,actions)),/F1_CAMPAIGN_INVALID_CONTINUATION/);
 assert.throws(()=>replayF1Campaign(d,envelope(d,[step('one'),next('two'),{...step('one'),action:{...step('one').action,command:{...step('one').action.command,requestId:'new-old-step'}}}])),/F1_CAMPAIGN_STALE_CHAPTER/);
 const done=full(d);assert.throws(()=>replayF1Campaign(d,{...done,actions:[...done.actions,{...next('one'),requestId:'final-next'}]}),/F1_CAMPAIGN_INVALID_CONTINUATION/);
 assert.throws(()=>replayF1Campaign(d,{...envelope(d),campaignVersion:2}),/F1_CAMPAIGN_VERSION_MISMATCH/);
 assert.throws(()=>debriefF1Campaign(d,envelope(d,[step('one')])),/F1_CAMPAIGN_NOT_FINISHED/);
});
test('renames preserve opening/completion snapshots, metrics, progress and idempotency',()=>{
 const d=fixture(),rename={kind:'rename',requestId:'rename-1',company:'  Compañía Céntimo  '};
 const actions=[step('one'),rename,next('two'),step('two'),next('three'),step('three')];
 const input=envelope(d,actions),r=replayF1Campaign(d,input),baseline=replayF1Campaign(d,full(d));
 assert.equal(r.company,'Compañía Céntimo');assert.equal(r.renames.length,1);
 assert.equal(r.chapters[0].companyAtCompletion,'Empresa Álamo');assert.equal(r.chapters[1].companyAtOpen,'Compañía Céntimo');
 assert.deepEqual(r.progress,baseline.progress);assert.deepEqual(r.chapters[2].result.state.metrics,baseline.chapters[2].result.state.metrics);
 assert.deepEqual(replayF1Campaign(d,{...input,actions:[...actions,rename]}),r);
 const during=replayF1Campaign(d,envelope(d,[rename,step('one')]));
 assert.equal(during.chapters[0].companyAtOpen,'Empresa Álamo');assert.equal(during.chapters[0].companyAtCompletion,'Compañía Céntimo');
 assert.throws(()=>replayF1Campaign(d,envelope(d,[{...rename,company:'<script>'}])),/INVALID_COMPANY_NAME/);
});
test('campaign rejects malformed contracts, backwards effects, missing carry keys and stage regressions',()=>{
 const mutations=[d=>d.chapters=[],d=>d.chapters[1].id='one',d=>d.chapters[0].carryMetrics=['trust'],d=>d.chapters[1].carryMetrics=['unknown'],d=>d.chapters[1].carryResources=['unknown'],d=>d.effects[0].atChapter='one',d=>d.effects[0].choice='missing',d=>d.effects[0].delta={unknown:1},d=>d.effects[0].delta={trust:Infinity},d=>d.effects.push({...d.effects[0]}),d=>{d.chapters[0].stage='diagnose';},d=>d.chapters[1].stage='invented'];
 for(const mutate of mutations){const d=fixture();mutate(d);assert.throws(()=>validateF1Campaign(d),/INVALID_F1_CAMPAIGN/);}
 const d=fixture();
 for(const actions of [null,Array(8193).fill(null),[null],[{kind:'unknown'}]])assert.throws(()=>replayF1Campaign(d,envelope(d,actions)),/F1_CAMPAIGN_ACTION_LIMIT|INVALID_F1_CAMPAIGN_ACTION/);
});
test('inherited bounds and delayed numeric overflow fail without mutating any source records',()=>{
 const bounded=fixture();bounded.effects[0].delta={capacity:-100};
 const input=envelope(bounded,[step('one'),next('two')]),saved=JSON.stringify({bounded,input});
 assert.throws(()=>replayF1Campaign(bounded,input),/F1_CAMPAIGN_METRIC_BOUND/);assert.equal(JSON.stringify({bounded,input}),saved);
 const d=fixture();d.chapters[0].case.scenario.initial.trust=1.6e308;d.effects[0].delta={trust:1.6e308};
 assert.throws(()=>replayF1Campaign(d,envelope(d,[step('one'),next('two')])),/F1_CAMPAIGN_METRIC_OVERFLOW/);
});
test('maximum 24 chapters fit ordered eight stages and rename/log limits remain bounded',()=>{
 const d=fixture();d.effects=[];
 d.chapters=Array.from({length:24},(_,i)=>({...chapter('c'+i),stage:DETROID_STAGES[Math.floor(i/3)].id,carryMetrics:[],carryResources:[]}));
 validateF1Campaign(d);
 const actions=d.chapters.flatMap((c,i)=>[...(i?[next(c.id)]:[]),step(c.id)]),r=replayF1Campaign(d,envelope(d,actions));
 assert.equal(r.finished,true);assert.deepEqual(r.progress,{done:24,total:24,percent:100});
 d.chapters.push(chapter('overflow'));assert.throws(()=>validateF1Campaign(d),/INVALID_F1_CAMPAIGN_CHAPTERS/);
 const base=fixture(),renames=Array.from({length:65},(_,i)=>({kind:'rename',requestId:'name-'+i,company:'Empresa '+i}));
 assert.throws(()=>replayF1Campaign(base,envelope(base,renames)),/F1_CAMPAIGN_RENAME_LIMIT/);
});
test('public projections use allowlists and returned snapshots cannot mutate definitions or history',()=>{
 const d=fixture(),input=full(d),before=JSON.stringify({d,input});
 const output=debriefF1Campaign(d,input);output.chapters[0].initialMetrics.trust=-999;output.observedEffects[0].delta.capacity=-999;
 const internal=replayF1Campaign(d,input);internal.chapters[0].definition.rubric[0].review='Mutated';
 assert.equal(JSON.stringify({d,input}),before);
 d.chapters[0].case.actors[0].editorialSecret='hidden-rubric';
 const c=d.chapters[0].case,v=viewF1(c,{scenarioId:c.scenario.id,scenarioVersion:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,company:'Empresa',actions:[]});
 assert.ok(!JSON.stringify(v).includes('hidden-rubric'));
 assert.ok(!JSON.stringify(viewF1Campaign(d,envelope(d))).includes('hidden-rubric'));
});

test('bounded editorial audit distinguishes complete reachability, resource dead ends and incomplete exploration',()=>{
 const c=chapter('audit').case,before=JSON.stringify(c);
 const complete=auditF1Scenario(c,100);
 assert.equal(complete.status,'complete');assert.equal(complete.limitReached,false);assert.ok(complete.terminalStates>=2);
 assert.equal(complete.grantsIndependentEvidence,false);assert.equal(complete.requiresProfessionalReview,true);
 assert.equal(JSON.stringify(c),before);
 const partial=auditF1Scenario(c,1);assert.equal(partial.status,'incomplete');assert.equal(partial.limitReached,true);
 c.resources.support_time=0;
 const dead=auditF1Scenario(c,100);assert.equal(dead.status,'invalid');assert.ok(dead.issues.some(i=>i.code==='dead_end'));
 for(const limit of [0,2001,1.5,NaN])assert.throws(()=>auditF1Scenario(c,limit),/INVALID_F1_AUDIT_LIMIT/);
});
test('audit detects an exposed decision that violates bounds and a missing defendable alternative',()=>{
 const c=chapter('audit').case;c.metricBounds.capacity.min=55;
 const invalid=auditF1Scenario(c,100);
 assert.equal(invalid.status,'invalid');assert.ok(invalid.issues.some(i=>i.choice==='fast'&&i.reason==='F1_METRIC_BOUND'));
 const only=chapter('single').case;
 only.scenario.nodes[0].choices=only.scenario.nodes[0].choices.slice(0,1);only.rules=only.rules.slice(0,1);
 const single=auditF1Scenario(only,100);
 assert.equal(single.status,'invalid');assert.ok(single.issues.some(i=>i.reason==='F1_INVALID_ALTERNATIVE'));
});

const auditSummary=({partition,frontierStates,exhausted,...report})=>report;
test('audit partitions preserve the frontier and equal a complete one-shot traversal',()=>{
 const c=chapter('partitioned').case,reports=[...auditF1ScenarioPartitions(c,{partitionSize:1,maxStates:100})];
 assert.ok(reports.length>1);
 reports.slice(0,-1).forEach((report,index)=>{
  assert.equal(report.partition,index+1);assert.equal(report.status,'incomplete');assert.equal(report.exhausted,false);
  assert.equal(report.limitReached,false);assert.ok(report.frontierStates>0);assert.equal(report.processedStates,index+1);
 });
 const final=reports.at(-1);assert.equal(final.exhausted,true);assert.equal(final.frontierStates,0);
 assert.equal(final.visitedStates,final.processedStates);assert.deepEqual(auditSummary(final),auditF1Scenario(c,100));
 const other=[...auditF1ScenarioPartitions(c,{partitionSize:3,maxStates:100})].at(-1);
 assert.deepEqual(auditSummary(other),auditSummary(final));
});
test('partition limits never turn a remaining frontier into a complete audit',()=>{
 const c=chapter('limited').case;
 for(const maxStates of [1,2,3]){
  const reports=[...auditF1ScenarioPartitions(c,{partitionSize:1,maxStates})],last=reports.at(-1);
  assert.equal(last.status,'incomplete');assert.equal(last.exhausted,false);assert.equal(last.limitReached,true);
  assert.equal(last.visitedStates,maxStates);assert.ok(last.frontierStates>0);
  assert.deepEqual(auditSummary(last),auditF1Scenario(c,maxStates));
 }
});
test('audit snapshots bind to the definition at creation and cannot be modified through reports',()=>{
 const c=chapter('snapshot').case,baseline=[...auditF1ScenarioPartitions(c,{partitionSize:1,maxStates:100})];
 const iterator=auditF1ScenarioPartitions(c,{partitionSize:1,maxStates:100});
 c.scenario.initial.capacity=-999;c.resources.support_time=0;
 const first=iterator.next().value;assert.deepEqual(first,baseline[0]);
 first.issues.push({node:'forged',code:'dead_end',choice:null,reason:null});first.visitedStates=-99;
 const remaining=[...iterator];assert.deepEqual(remaining,baseline.slice(1));assert.equal(iterator.next().done,true);
 for(const hidden of ['actions','reasoning','pending','frontier','trace','criteria'])assert.ok(!Object.hasOwn(remaining.at(-1),hidden));
});
test('continuing partitions detects a later resource dead end instead of approving an early clean page',()=>{
 const c=chapter('late-failure').case;c.resources.support_time=1;
 for(const option of c.scenario.nodes[0].choices)option.next='review';
 c.scenario.nodes.splice(1,0,{id:'review',title:'Revisión de fixture',choices:[
  {id:'check',label:'Comprobar',next:'close',delta:{}},{id:'recover',label:'Recuperar',next:'close',delta:{}},
 ]});
 c.rules.push(...['check','recover'].map(choice=>({node:'review',choice,requires:[],spend:{support_time:1}})));
 c.rubric.push({...structuredClone(c.rubric[0]),node:'review'});
 const pages=[...auditF1ScenarioPartitions(c,{partitionSize:1,maxStates:100})];
 assert.equal(pages[0].status,'incomplete');assert.deepEqual(pages[0].issues,[]);
 const last=pages.at(-1);assert.equal(last.status,'invalid');assert.equal(last.exhausted,true);
 assert.ok(last.issues.some(issue=>issue.node==='review'&&issue.code==='dead_end'));
});
test('pending effects remain in audit equivalence when current metrics and resources converge',()=>{
 const c=chapter('pending').case;c.information=[];
 for(const option of c.scenario.nodes[0].choices){option.next='review';option.delta={};}
 c.scenario.nodes[0].choices[0].later=[{at:'close',delta:{capacity:-100}}];
 c.scenario.nodes.splice(1,0,{id:'review',title:'Convergencia de fixture',choices:[
  {id:'check',label:'Comprobar',next:'close',delta:{}},{id:'recover',label:'Recuperar',next:'close',delta:{}},
 ]});
 c.rules.push(...['check','recover'].map(choice=>({node:'review',choice,requires:[],spend:{}})));
 c.rubric.push({...structuredClone(c.rubric[0]),node:'review'});
 const last=[...auditF1ScenarioPartitions(c,{partitionSize:1,maxStates:100})].at(-1);
 assert.equal(last.status,'invalid');assert.equal(last.exhausted,true);assert.ok(last.terminalStates>0);
 assert.ok(last.issues.some(issue=>issue.node==='review'&&issue.reason==='F1_METRIC_BOUND'));
});
test('partition audit validates work and total limits independently and remains deterministic',()=>{
 const c=chapter('limits').case;
 for(const options of [null,[],{partitionSize:0},{partitionSize:2001},{partitionSize:1.5},{maxStates:0},{maxStates:100001},{maxStates:Infinity}])assert.throws(()=>auditF1ScenarioPartitions(c,options),/INVALID_F1_AUDIT_/);
 assert.deepEqual([...auditF1ScenarioPartitions(c,{partitionSize:2,maxStates:100})],[...auditF1ScenarioPartitions(c,{partitionSize:2,maxStates:100})]);
 const iterator=auditF1ScenarioPartitions(c,{partitionSize:2000,maxStates:100000});
 assert.equal(iterator.next().value.status,'complete');assert.equal(iterator.next().done,true);
});
