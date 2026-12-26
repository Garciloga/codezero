import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {journey,debrief,explore} from '../lib/detroid/retrospective.ts';
import {practiceActions} from '../lib/detroid/practice-actions.ts';
import {validPracticeActions} from '../lib/detroid/practice-action-contract.ts';
import {readDebrief} from '../lib/detroid/client.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
import {loadTs} from './helpers/load-typescript.mjs';
const {presentDebrief}=loadTs('lib/detroid/presentation-server.ts');
const require=createRequire(import.meta.url),exports={};
new Function('require','exports',ts.transpileModule(fs.readFileSync('app/components/detroid-practice-actions.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(require,exports);
const Cards=exports.default;
const command=(node,choice)=>({node,choice,requestId:node,reason:'Revisé los hechos y los riesgos antes de decidir.',confidence:70,assistance:'independent'});
const original=[command('request','promise'),command('commitment','expand'),command('review','recover')];

test('every completed route yields at most three factual suggestions linked to legal forks',()=>{
 let routes=0;
 function walk(commands){
  const path=journey(FIRST_CHAPTER,commands);
  if(!path.finished){for(const choice of path.choices)walk([...commands,command(path.current,choice.id)]);return;}
  routes++;
  const before=JSON.stringify(commands),data=debrief(FIRST_CHAPTER,commands);
  assert.ok(data.practiceActions.length>=1&&data.practiceActions.length<=3);
  assert.equal(new Set(data.practiceActions.map(a=>a.id)).size,data.practiceActions.length);
  assert.equal(validPracticeActions(data.practiceActions,data.decisions),true);
  for(const action of data.practiceActions){
   const source=data.decisions.find(d=>d.id===action.sourceNode&&d.decision.sequence===action.sourceSequence);assert.ok(source);
   const fork=explore(FIRST_CHAPTER,commands,{forkSequence:action.sourceSequence,commands:[]},true);
   assert.equal(fork.journey.current,source.id);assert.equal(fork.comparison,null);assert.equal(fork.grantsIndependentEvidence,false);
   assert.ok(fork.journey.choices.some(choice=>choice.id!==source.decision.choice));
   assert.equal(action.status,'suggested');assert.equal(action.grantsIndependentEvidence,false);
   assert.ok(!Object.hasOwn(action,'score'));assert.ok(!Object.hasOwn(action,'dueAt'));
  }
  assert.equal(JSON.stringify(commands),before);
 }
 walk([]);assert.ok(routes>10);
});
test('suggestions distinguish commercial tradeoffs, recovery and verification without inventing gaps',()=>{
 assert.deepEqual(debrief(FIRST_CHAPTER,original).practiceActions.map(a=>a.id),['scope','value','recovery']);
 const careful=[command('request','investigate'),command('findings','ask'),command('coordination','scope'),command('commitment','check'),command('review','maintain')];
 assert.deepEqual(debrief(FIRST_CHAPTER,careful).practiceActions.map(a=>a.id),['verification']);
 assert.throws(()=>practiceActions(journey(FIRST_CHAPTER,[])),/ATTEMPT_NOT_FINISHED/);
 const path=journey(FIRST_CHAPTER,original);assert.deepEqual(practiceActions({...path,version:2}),[]);assert.deepEqual(practiceActions({...path,scenario:'unmapped'}),[]);
 assert.deepEqual(debrief(FIRST_CHAPTER,[original[0],original[0],...original.slice(1)]).practiceActions,debrief(FIRST_CHAPTER,original).practiceActions);
});
test('all four locales preserve source IDs and show objective, review criterion and escaped reasoning',()=>{
 const data={id:'attempt-1',revision:3,...debrief(FIRST_CHAPTER,original)};data.decisions[0].decision.reason='<script>untrusted()</script>';
 for(const locale of ['es','en','pt','fr']){
  const localized=presentDebrief(data,locale),copy=detroidCopy(locale).practice;
  assert.deepEqual(localized.practiceActions.map(a=>[a.id,a.sourceSequence,a.sourceNode]),data.practiceActions.map(a=>[a.id,a.sourceSequence,a.sourceNode]));
  if(locale!=='es')assert.notEqual(localized.practiceActions[0].title,data.practiceActions[0].title);
  const html=renderToStaticMarkup(React.createElement(Cards,{actions:localized.practiceActions,decisions:localized.decisions,copy,disabled:true,onExplore:()=>{}}));
  for(const value of [copy.title,copy.objective,copy.closure,copy.notice,'<ol>','disabled=""','&lt;script&gt;'])assert.ok(html.includes(value),locale+': '+value);
  assert.ok(!html.includes('<script>'));assert.ok(!html.includes('href="/role-training'));
 }
});
test('practice button targets the source sequence and missing source never renders an orphan card',()=>{
 const data=debrief(FIRST_CHAPTER,original);let sequence;
 const props={actions:data.practiceActions,decisions:data.decisions,copy:detroidCopy('es').practice,disabled:false,onExplore:value=>sequence=value};
 const tree=Cards(props);
 const item=tree.props.children[2].props.children[1];
 item.props.children.at(-1).props.onClick();assert.equal(sequence,2);
 assert.equal(Cards({...props,actions:[]}),null);
 const html=renderToStaticMarkup(React.createElement(Cards,{...props,decisions:[]}));assert.ok(!html.includes('<button'));
});
test('client rejects missing, unlinked or falsely completed recommendations before display',async()=>{
 const data={id:'attempt-1',revision:3,...debrief(FIRST_CHAPTER,original)};
 assert.deepEqual(await readDebrief(data.id,3,'es',undefined,async()=>Response.json(data)),data);
 const a=data.practiceActions[0];
 for(const actions of [undefined,[{...a,sourceSequence:99}],[{...a,sourceNode:'future'}],[{...a,status:'completed'}],[{...a,grantsIndependentEvidence:true}],[a,a],[a,{...a,id:'inferred_job_fit'}],Array(4).fill(a)]){
  await assert.rejects(readDebrief(data.id,3,'es',undefined,async()=>Response.json({...data,practiceActions:actions})),e=>e.problem==='retry');
 }
});
