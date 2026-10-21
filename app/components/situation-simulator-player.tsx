"use client";
import {useState} from "react";
import {applyChoice,simulationComplete,startSimulation,summarizeSimulation,type SimulatorScenario,type SimulatorState,SIMULATOR_COPY} from "../../lib/situation-simulator";

type Copy={[K in Exclude<keyof typeof SIMULATOR_COPY,"bands">]:string}&{bands:Record<keyof typeof SIMULATOR_COPY.bands,string>};
const format=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));

/** Receives already-translated scenarios and copy; all scoring stays deterministic and local. */
export default function SituationSimulatorPlayer({scenarios,copy,report}:{scenarios:SimulatorScenario[];copy:Copy;report:{label:string;hrefs:Record<string,string>}}){
 const [state,setState]=useState<SimulatorState|null>(null);
 const [selected,setSelected]=useState<number|null>(null);
 const [revealed,setRevealed]=useState(false);
 const scenario=state?scenarios.find(s=>s.key===state.scenario)??null:null;
 function begin(key:string){setState(startSimulation(key,scenarios));setSelected(null);setRevealed(false);}
 function confirm(){if(!state||selected===null)return;setState(applyChoice(state,selected,scenarios));setRevealed(true);}
 function next(){setSelected(null);setRevealed(false);}

 if(!state||!scenario)return <section className="card" aria-labelledby="simulator-choose"><h2 id="simulator-choose">{copy.choose}</h2>
  <div className="grid grid2">{scenarios.map(s=><article className="card" key={s.key}><span className="pill">{s.role}</span><h3>{s.title}</h3><p>{s.context}</p><button type="button" className="btn" onClick={()=>begin(s.key)}>{copy.start}</button></article>)}</div>
 </section>;

 const done=simulationComplete(state,scenarios);
 const feedback=<p className="muted"><a href={report.hrefs[scenario.key]}>{report.label}</a></p>;
 const metrics=<p className="muted" aria-live="polite">{copy.trust}: {state.metrics.trust}/100 · {copy.risk}: {state.metrics.risk}/100</p>;
 if(done&&!revealed){
  const summary=summarizeSimulation(state,scenarios);
  return <section className="card" aria-labelledby="simulator-summary"><span className="pill">{scenario.role}</span><h2 id="simulator-summary">{copy.summary} · {scenario.title}</h2>{metrics}
   <p><strong>{copy.score}:</strong> {summary.score}/100 · <strong>{copy.critical}:</strong> {summary.critical}</p>
   <p role="status">{copy.bands[summary.band]}</p>
   <h3>{copy.reviewTitle}</h3>
   {summary.review.length?<ol>{summary.review.map(r=>{const step=scenario.steps[r.step];return <li key={r.step}><p><strong>{step.prompt}</strong></p><p>{copy.yourChoice}: {step.options[r.chosen].text}. {step.options[r.chosen].feedback}</p><p>{copy.bestChoice}: {step.options[r.best].text}. {step.options[r.best].feedback}</p></li>;})}</ol>:<p>{copy.allBest}</p>}
   <div className="public-actions"><button type="button" className="btn" onClick={()=>begin(scenario.key)}>{copy.restart}</button> <button type="button" className="btn secondary" onClick={()=>setState(null)}>{copy.other}</button></div>{feedback}
  </section>;
 }

 const index=revealed?state.choices.length-1:state.choices.length;
 const step=scenario.steps[index];
 const picked=revealed?step.options[state.choices[index]]:null;
 return <section className="card" aria-labelledby="simulator-step"><span className="pill">{scenario.role}</span><h2 id="simulator-step">{scenario.title}</h2>
  <p className="muted">{format(copy.step,index+1,scenario.steps.length)}</p>{metrics}
  <fieldset disabled={revealed}><legend><strong>{step.prompt}</strong></legend>
   {step.options.map((option,i)=><label key={i} style={{display:"block",margin:".5rem 0"}}><input type="radio" name={`step-${index}`} checked={(revealed?state.choices[index]:selected)===i} onChange={()=>setSelected(i)}/> {option.text}</label>)}
  </fieldset>
  {picked?<div role="status"><h3>{copy.outcome}</h3><p>{picked.feedback}</p><button type="button" className="btn" onClick={next}>{done?copy.finish:copy.next}</button></div>
   :<button type="button" className="btn" disabled={selected===null} onClick={confirm}>{copy.confirm}</button>}{feedback}
 </section>;
}
