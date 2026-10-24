"use client";
import {useEffect,useRef,useState} from 'react';
import {applyChoice,simulationComplete,startSimulation,summarizeSimulation,type SimulatorScenario,type SimulatorState,SIMULATOR_COPY} from '../../lib/situation-simulator';
import {rewindSimulation} from '../../lib/simulation-replay';
import {useLanguage} from './localization/provider';

type Copy={[K in Exclude<keyof typeof SIMULATOR_COPY,'bands'>]:string}&{bands:Record<keyof typeof SIMULATOR_COPY.bands,string>};
const format=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));
import dynamic from 'next/dynamic';
import SimulationReceiptPanel from './simulation-receipt';
import type {SimulationRequest} from '../../lib/simulation-save';
import LocalizedContent from './localization/client';
const Journey=dynamic(()=>import('./simulation-journey'));
import {simulationExperienceCopy as extra} from '../../lib/localization/simulation-experience';

/** Deterministic practice with idempotent server receipts. Rewinding replays only retained decisions. */
export default function SituationSimulatorPlayer({scenarios,copy,report}:{scenarios:SimulatorScenario[];copy:Copy;report:{label:string;hrefs:Record<string,string>}}){
 const [state,setState]=useState<SimulatorState|null>(null);
 const [selected,setSelected]=useState<number|null>(null);
 const [revealed,setRevealed]=useState(false);
 const [showJourney,setShowJourney]=useState(false);
 // AC-04: one request id per run; rewinding keeps it, so a run is stored once on the server.
 const [run,setRun]=useState<string|null>(null);
 const requests=useRef(new Map<string,SimulationRequest>());
 const heading=useRef<HTMLHeadingElement>(null);
 const {locale}=useLanguage();const words=extra[locale]??extra.es;
 const scenario=state?scenarios.find(s=>s.key===state.scenario)??null:null;
 useEffect(()=>{if(state)heading.current?.focus();},[state?.scenario,state?.choices.length,revealed]);
 function begin(key:string){setState(startSimulation(key,scenarios));setRun(typeof crypto!=='undefined'&&'randomUUID' in crypto?crypto.randomUUID():null);requests.current.clear();setSelected(null);setRevealed(false);}
 function confirm(){if(!state||selected===null||revealed)return;setState(applyChoice(state,selected,scenarios));setRevealed(true);}
 function next(){setSelected(null);setRevealed(false);}
 function rewind(index:number){if(!state)return;setState(rewindSimulation(state,index,scenarios));setSelected(null);setRevealed(false);}
 function exit(){setRun(null);requests.current.clear();setState(null);setSelected(null);setRevealed(false);}
 if(!state||!scenario)return <section aria-labelledby="simulator-choose"><h2 id="simulator-choose" style={{marginBottom:20}}>{copy.choose}</h2><div className="gx-case-picker">{scenarios.map(s=><article className="gx-panel" key={s.key}><span className="gx-role">{s.role}</span><h3>{s.title}</h3><p>{s.context}</p><button type="button" className="gx-button" onClick={()=>begin(s.key)}>{copy.start} <span aria-hidden="true">→</span></button></article>)}</div></section>;
 const done=simulationComplete(state,scenarios);
 const feedback=<p><a className="gx-text-link" href={report.hrefs[scenario.key]}>{report.label}</a></p>;
 const journey=<Journey scenario={scenario} completed={state.choices.length} revealed={revealed} onRewind={rewind}/>;
 const metrics=<div className="gx-metrics" aria-live="polite"><span>{copy.trust}: <strong>{state.metrics.trust}/100</strong></span><span>{copy.risk}: <strong>{state.metrics.risk}/100</strong></span></div>;
 if(done&&!revealed){
  const summary=summarizeSimulation(state,scenarios);
  return <section className="gx-panel" aria-labelledby="simulator-summary"><span className="gx-role">{scenario.role}</span><h2 ref={heading} tabIndex={-1} id="simulator-summary" className="gx-case-title">{copy.summary} · {scenario.title}</h2>{metrics}<p>{words.note}</p>
   <p><strong>{copy.score}:</strong> {summary.score}/100 · <strong>{copy.critical}:</strong> {summary.critical}</p><p role="status">{copy.bands[summary.band]}</p>
   <SimulationReceiptPanel run={run} scenario={scenario.key} choices={state.choices} requests={requests.current}/>
   {journey}<h3>{copy.reviewTitle}</h3>{summary.review.length?<ol>{summary.review.map(r=>{const step=scenario.steps[r.step];return <li key={r.step}><p><strong>{step.prompt}</strong></p><p>{copy.yourChoice}: {step.options[r.chosen].text}. {step.options[r.chosen].feedback}</p><p>{copy.bestChoice}: {step.options[r.best].text}. {step.options[r.best].feedback}</p><button className="gx-secondary" type="button" onClick={()=>rewind(r.step)}>{words.rewind}</button></li>;})}</ol>:<p>{copy.allBest}</p>}
   <div className="gx-case-actions"><button type="button" className="gx-button" onClick={()=>begin(scenario.key)}>{copy.restart}</button><button type="button" className="gx-secondary" onClick={exit}>{copy.other}</button></div>{feedback}
  </section>;
 }
 const index=revealed?state.choices.length-1:state.choices.length;
 const step=scenario.steps[index];
 const picked=revealed?step.options[state.choices[index]]:null;
 return <section className="gx-panel" aria-labelledby="simulator-step"><div className="gx-section-heading"><span className="gx-role">{words.practice} · {scenario.role}</span><button type="button" className="gx-secondary" onClick={exit}>{words.exit}</button></div><h2 ref={heading} tabIndex={-1} id="simulator-step" className="gx-case-title">{scenario.title}</h2>
  <p>{format(copy.step,index+1,scenario.steps.length)}</p><div className="gx-step-track" role="img" aria-label={format(copy.step,index+1,scenario.steps.length)}><span style={{width:`${(index+1)/scenario.steps.length*100}%`}}/></div>
  <details className="gx-context"><summary>{words.context}</summary><p>{scenario.context}</p></details>{metrics}
  <fieldset className="gx-choices" disabled={revealed}><legend>{step.prompt}</legend>{step.options.map((option,i)=><label className="gx-choice" key={i}><input type="radio" name={`step-${index}`} checked={(revealed?state.choices[index]:selected)===i} onChange={()=>setSelected(i)}/><span>{option.text}</span></label>)}</fieldset>
  {picked?<div className="gx-outcome" role="status"><h3>{copy.outcome}</h3><p>{picked.feedback}</p><div className="gx-case-actions"><button type="button" className="gx-button" onClick={next}>{done?copy.finish:copy.next}</button><button type="button" className="gx-secondary" onClick={()=>rewind(index)}>{words.rewind}</button></div></div>:<div className="gx-case-actions"><button type="button" className="gx-button" disabled={selected===null} onClick={confirm}>{copy.confirm}</button>{index>0&&<button type="button" className="gx-secondary" onClick={()=>rewind(index-1)}>{words.rewind}</button>}</div>}
  <details className="gx-simulation-navigation" onToggle={e=>setShowJourney(e.currentTarget.open)}><summary><LocalizedContent>Explorar el recorrido</LocalizedContent></summary>{showJourney?journey:null}</details><small>{words.note}</small>{feedback}
 </section>;
}
