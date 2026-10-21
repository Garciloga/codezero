import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {SIMULATOR_SCENARIOS,SIMULATOR_COPY,situationSimulatorEnabled,startSimulation,applyChoice,simulationComplete,summarizeSimulation} from '../lib/situation-simulator.ts';
import {TOOL_LABS,TOOL_LABS_COPY,toolLabsEnabled,parseLabNumber,checkLab,checkLabTask} from '../lib/tool-labs.ts';

test('simulator and tool lab previews stay off unless explicitly enabled',()=>{
 assert.equal(situationSimulatorEnabled({}),false);assert.equal(situationSimulatorEnabled({GARCILOGA_SITUATION_SIMULATOR:'true'}),false);assert.equal(situationSimulatorEnabled({GARCILOGA_SITUATION_SIMULATOR:'1'}),true);
 assert.equal(toolLabsEnabled({}),false);assert.equal(toolLabsEnabled({GARCILOGA_TOOL_LABS:'1'}),true);
});
test('every scenario step has one strongest option, distinct options and critical choices scored zero',()=>{
 assert.equal(new Set(SIMULATOR_SCENARIOS.map(s=>s.key)).size,SIMULATOR_SCENARIOS.length);
 for(const s of SIMULATOR_SCENARIOS){assert.ok(s.steps.length>=4,s.key);for(const step of s.steps){
  assert.equal(step.options.filter(o=>o.quality===3).length,1,step.prompt);assert.equal(new Set(step.options.map(o=>o.text)).size,step.options.length);
  for(const o of step.options){assert.ok(o.feedback.length>40);if(o.critical)assert.equal(o.quality,0);}}}
});
test('simulation transitions are pure, bounded and reject out-of-range or extra choices',()=>{
 const s=SIMULATOR_SCENARIOS[0],start=startSimulation(s.key);
 assert.throws(()=>startSimulation('unknown'),/UNKNOWN_SCENARIO/);
 for(const bad of [-1,3,1.5,NaN])assert.throws(()=>applyChoice(start,bad),/INVALID_CHOICE/);
 const next=applyChoice(start,0);assert.deepEqual(start.choices,[]);assert.deepEqual(next.choices,[0]);
 assert.throws(()=>summarizeSimulation(next),/SIMULATION_INCOMPLETE/);
 let worst=start;for(const step of s.steps)worst=applyChoice(worst,step.options.reduce((w,o,i)=>o.quality<step.options[w].quality?i:w,0));
 assert.ok(simulationComplete(worst));assert.throws(()=>applyChoice(worst,0),/SIMULATION_COMPLETE/);
 assert.ok(worst.metrics.trust>=0&&worst.metrics.risk<=100);
});
test('summary rewards the strongest path and flags any critical decision for review',()=>{
 for(const s of SIMULATOR_SCENARIOS){
  let best=startSimulation(s.key);for(const step of s.steps)best=applyChoice(best,step.options.findIndex(o=>o.quality===3));
  assert.deepEqual(summarizeSimulation(best),{score:100,critical:0,band:'solid',review:[]});
  const criticalStep=s.steps.findIndex(step=>step.options.some(o=>o.critical));
  let mixed=startSimulation(s.key);s.steps.forEach((step,i)=>{mixed=applyChoice(mixed,i===criticalStep?step.options.findIndex(o=>o.critical):step.options.findIndex(o=>o.quality===3));});
  const summary=summarizeSimulation(mixed);assert.equal(summary.band,'review');assert.equal(summary.critical,1);assert.equal(summary.review.length,1);assert.equal(summary.review[0].step,criticalStep);
 }
});
test('lab answers are consistent with the fictitious datasets',()=>{
 const [funnel,crm,desk]=['spreadsheet-funnel','crm-pipeline','helpdesk-triage'].map(k=>TOOL_LABS.find(l=>l.key===k));
 assert.equal(funnel.tasks[0].answer,funnel.rows.reduce((s,r)=>s+r[2],0));
 assert.equal(funnel.tasks[1].answer,funnel.rows[1][2]/funnel.rows[1][1]*100);
 const rates=funnel.rows.map(r=>r[2]/r[1]);assert.equal(funnel.tasks[2].answer,rates.indexOf(Math.max(...rates)));
 assert.equal(crm.tasks[0].answer,crm.rows.filter(r=>r[1]==='Propuesta').reduce((s,r)=>s+r[2],0));
 assert.equal(crm.tasks[1].answer,crm.rows.filter(r=>r[3]==='Sin registrar').length);
 assert.equal(desk.tasks[1].answer,desk.rows.filter(r=>r[3]>r[4]).length);
 const t105=desk.rows.find(r=>r[0]==='T-105');assert.equal(desk.tasks[2].answer,t105[4]-t105[3]);
 const first=desk.rows.reduce((a,b)=>b[2]>a[2]?b:a);assert.equal(desk.tasks[0].options[desk.tasks[0].answer],first[0]);
 for(const lab of TOOL_LABS){for(const row of lab.rows)assert.equal(row.length,lab.columns.length);for(const t of lab.tasks)if(t.kind==='choice')assert.ok(t.answer>=0&&t.answer<t.options.length);}
});
test('lab number parsing accepts common formats and checking reports unanswered items',()=>{
 for(const [input,value] of [['30',30],['30 %',30],['30,5',30.5],['110 000',110000],['110,000',110000],['$48000',48000],['-4',-4]])assert.equal(parseLabNumber(input),value,input);
 for(const input of ['','abc','1.2.3','12a'])assert.equal(parseLabNumber(input),null,input);
 const lab=TOOL_LABS[0];assert.throws(()=>checkLab(lab,[]),/INVALID_LAB_ANSWERS/);
 const result=checkLab(lab,['146','30.05',2,null]);assert.deepEqual(result.results,[true,true,true,null]);assert.equal(result.correct,3);
 assert.equal(checkLabTask(lab.tasks[0],'145'),false);assert.equal(checkLabTask(lab.tasks[2],1),false);
});
test('simulator and lab copy is translated in every locale and keeps numeric facts',()=>{
 const strings=new Set();const add=s=>strings.add(s);
 for(const s of SIMULATOR_SCENARIOS){add(s.title);add(s.role);add(s.context);for(const st of s.steps){add(st.prompt);for(const o of st.options){add(o.text);add(o.feedback);}}}
 const walk=o=>{for(const v of Object.values(o))typeof v==='string'?add(v):walk(v);};walk(SIMULATOR_COPY);walk(TOOL_LABS_COPY);
 for(const l of TOOL_LABS){add(l.tool);add(l.title);add(l.intro);l.columns.forEach(c=>add(c.label));l.rows.forEach(r=>r.forEach((c,i)=>{if(typeof c==='string'&&l.columns[i].kind!=='name')add(c);}));for(const t of l.tasks){add(t.prompt);add(t.explanation);if(t.kind==='choice')t.options.filter(o=>!/^T-\d+$/.test(o)&&o!=='Puerto Seguros').forEach(add);}}
 const digits=s=>(s.match(/\d+/g)??[]).sort();
 for(const lang of ['en','pt','fr']){
  const messages=Object.assign({},...['server','client-extension','technical','social','mixed','suggestions','curriculum','extension'].map(k=>JSON.parse(fs.readFileSync(`lib/localization/${lang}-${k}.json`))));
  for(const s of strings){assert.ok(messages[s],`${lang}: ${s}`);assert.deepEqual(digits(messages[s].replace(/(\d),(\d{3})/g,'$1 $2')),digits(s),`${lang}: ${s}`);}
 }
});
test('preview reports prefill the suggestions form only for whitelisted modules and activities',async()=>{
 const {previewFeedbackHref,previewFeedbackPrefill}=await import('../lib/preview-feedback.ts');
 assert.equal(previewFeedbackHref('simulator','support-export','en'),'/help/suggestions?module=simulator&context=support-export&lang=en');
 const prefill=previewFeedbackPrefill('simulator','support-export','en');
 assert.equal(prefill.category,'contenido');assert.ok(prefill.title.includes('Incidente de exportación en Faro'));assert.ok(prefill.detail.includes('Idioma: en'));assert.ok(prefill.title.length<=160);
 assert.ok(previewFeedbackPrefill('tool-labs','crm-pipeline','xx').detail.includes('Idioma: es'));
 for(const [m,c] of [['simulator','<script>'],['admin','support-export'],['tool-labs','support-export'],[undefined,undefined],['__proto__','x'],['simulator','toString']])assert.equal(previewFeedbackPrefill(m,c,'es'),null);
});
