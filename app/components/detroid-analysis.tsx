'use client';

import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import type {Locale} from '../../lib/localization/shared';
import type {DetroidCopy} from '../../lib/localization/detroid';
import type {ExplorationInput} from '../../lib/detroid/retrospective';
import type {Command} from '../../lib/detroid/engine';
import {DetroidRequestError,readDebrief,requestExploration,type AttemptJourney,type DebriefView,type ExplorationView,type FlowProblem} from '../../lib/detroid/client';
import {detroidJourneyNavigationCopy} from '../../lib/localization/detroid-journey-navigation';
import DetroidJourney from './detroid-journey';
import DetroidPracticeActions from './detroid-practice-actions';

type Job={kind:'debrief'}|{kind:'branch';input:ExplorationInput};
export default function DetroidAnalysis({attempt,locale,copy:t,onAccessLost}:{attempt:AttemptJourney;locale:Locale;copy:DetroidCopy;onAccessLost:()=>void}){
 const a=t.analysis,ids=useId(),[summary,setSummary]=useState<DebriefView|null>(null),[branch,setBranch]=useState<ExplorationView|null>(null);
 const [commands,setCommands]=useState<Command[]>([]),[fork,setFork]=useState(1),[choice,setChoice]=useState(''),[reason,setReason]=useState(''),[confidence,setConfidence]=useState('50'),[assistance,setAssistance]=useState<'independent'|'guided'>('independent');
 const [busy,setBusy]=useState(false),[pending,setPending]=useState<Job|null>(null),[problem,setProblem]=useState<FlowProblem|null>(null),[loaded,setLoaded]=useState(false);
 const flight=useRef(false),controller=useRef<AbortController|null>(null),summaryHeading=useRef<HTMLHeadingElement>(null),branchHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>()=>{const active=controller.current;controller.current=null;active?.abort();},[]);
 const blocked=busy||pending!==null||problem==='conflict';
 const metric=(key:string)=>t.journey.metricNames[key]??t.journey.unknownMetric;
 async function run(job:Job){
  if(flight.current)return;setPending(job);flight.current=true;setBusy(true);setProblem(null);setLoaded(false);
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),20000);
  try{
   if(job.kind==='debrief'){
    const result=await readDebrief(attempt.id,attempt.revision,locale,abort.signal);
    if(controller.current!==abort)return;
    if(abort.signal.aborted)throw new DetroidRequestError('retry');
    setSummary(result);
   }
   else{
    const result=await requestExploration(attempt.id,attempt.revision,job.input,locale,abort.signal);
    if(controller.current!==abort)return;
    if(abort.signal.aborted)throw new DetroidRequestError('retry');
    setBranch(result);setCommands(job.input.commands);setChoice('');setReason('');
   }
   setPending(null);setLoaded(true);
   requestAnimationFrame(()=>{if(controller.current===abort&&!abort.signal.aborted){if(job.kind==='debrief')summaryHeading.current?.focus();else branchHeading.current?.focus();}});
  }catch(error){
   if(controller.current!==abort)return;
   const kind=error instanceof DetroidRequestError?error.problem:'retry';setProblem(kind);
   setPending(kind==='retry'?job:null);
   if(kind==='conflict'){setSummary(null);setBranch(null);setCommands([]);}
   if(kind==='access')onAccessLost();
  }finally{clearTimeout(timer);if(controller.current===abort){flight.current=false;setBusy(false);}}
 }
 function practice(sequence:number){setFork(sequence);void run({kind:'branch',input:{forkSequence:sequence,commands:[]}});}
 function open(){void run({kind:'branch',input:{forkSequence:fork,commands:[]}});}
 function step(event:FormEvent){
  event.preventDefault();if(!branch)return;
  const command:Command={requestId:crypto.randomUUID(),node:branch.journey.current,choice,reason,confidence:Number(confidence),assistance};
  void run({kind:'branch',input:{forkSequence:branch.forkSequence,commands:[...commands,command]}});
 }
 function close(){const active=controller.current;controller.current=null;active?.abort();flight.current=false;setBusy(false);setBranch(null);setCommands([]);setPending(null);setProblem(null);setChoice('');setReason('');setLoaded(false);}
 const originalChoice=attempt.nodes.find(node=>node.decision?.sequence===branch?.forkSequence)?.decision?.choice;
 const choices=branch?.journey.choices.filter(option=>commands.length>0||option.id!==originalChoice)??[];
 return <section className="detroid-analysis" aria-busy={busy}>
  <h2>{a.title}</h2><p>{t.review}</p>
  <p role="status">{busy?a.loading:loaded?a.loaded:''}</p>
  {problem&&<p role="alert">{problem==='retry'?a.retryNotice:problem==='conflict'?a.conflict:problem==='access'?t.access:t.invalid}</p>}
  {pending&&!busy&&<button type="button" onClick={()=>void run(pending)}>{t.retry}</button>}
  {problem==='conflict'&&<a href={'/detroid?attempt='+encodeURIComponent(attempt.id)}>{t.reload}</a>}
  <button type="button" disabled={blocked} onClick={()=>void run({kind:'debrief'})}>{a.load}</button>
  {summary&&<section>
   <h3 ref={summaryHeading} tabIndex={-1}>{a.metrics}</h3><div className="detroid-table"><table><caption>{t.journey.metrics}</caption><thead><tr><th scope="col">{t.journey.unknownMetric}</th><th scope="col">{a.before}</th><th scope="col">{a.after}</th><th scope="col">{a.change}</th></tr></thead><tbody>{summary.metrics.map(row=><tr key={row.metric}><th scope="row">{metric(row.metric)}</th><td>{row.before}</td><td>{row.after}</td><td>{row.change>0?'+':''}{row.change}</td></tr>)}</tbody></table></div>
   <h3>{a.effects}</h3>{summary.observedEffects.length?<ul>{summary.observedEffects.map(effect=><li key={effect.key}>{t.journey.cause} {effect.causeSequence}: {summary.decisions.find(node=>node.decision?.sequence===effect.causeSequence)?.decision?.label}. {Object.entries(effect.delta).map(([key,value])=>`${metric(key)} ${value>0?'+':''}${value}`).join(', ')}</li>)}</ul>:<p>{a.noEffects}</p>}
   <p>{t.assistance}: {t.guided} {summary.assistance.guided}; {t.independent} {summary.assistance.independent}.</p>
  </section>}
  {summary&&<DetroidPracticeActions actions={summary.practiceActions} decisions={summary.decisions} copy={t.practice} disabled={blocked} onExplore={practice}/>}
  <h3>{a.explore}</h3><p>{a.temporary}</p>
  <label htmlFor={ids+'-fork'}>{a.fork}</label><select id={ids+'-fork'} disabled={blocked} value={fork} onChange={event=>{close();setFork(Number(event.target.value));}}>{attempt.nodes.filter(node=>node.decision).map(node=><option key={node.id} value={node.decision!.sequence}>{node.decision!.sequence} · {node.title}</option>)}</select>
  <button type="button" disabled={blocked} onClick={open}>{a.open}</button>
  {(branch||pending?.kind==='branch')&&<button type="button" disabled={problem==='conflict'} onClick={close}>{a.close}</button>}
  {branch&&<section>
   <h3 ref={branchHeading} tabIndex={-1}>{a.branchTitle}</h3>
   <DetroidJourney key={branch.forkSequence+':'+commands.length} journey={branch.journey} company={attempt.company} labels={{...t.journey,title:a.branchTitle}} lang={locale} kind="exploration" forkSequence={branch.forkSequence} navigation={detroidJourneyNavigationCopy(locale)}/>
   {!branch.journey.finished?<form onSubmit={step}><fieldset disabled={blocked}><legend>{a.step}</legend><p>{branch.journey.nodes.find(node=>node.id===branch.journey.current)?.title}</p>
    {choices.map(option=><label className="detroid-option" key={option.id}><input type="radio" name={ids+'-choice'} value={option.id} checked={choice===option.id} onChange={()=>setChoice(option.id)} required/>{option.label}</label>)}
    <label htmlFor={ids+'-reason'}>{t.reason}</label><textarea id={ids+'-reason'} value={reason} onChange={event=>setReason(event.target.value)} minLength={10} maxLength={4000} required/>
    <label htmlFor={ids+'-confidence'}>{t.confidence}</label><input id={ids+'-confidence'} type="number" min={0} max={100} step={1} required value={confidence} onChange={event=>setConfidence(event.target.value)}/>
    <label htmlFor={ids+'-assistance'}>{t.assistance}</label><select id={ids+'-assistance'} value={assistance} onChange={event=>setAssistance(event.target.value as 'independent'|'guided')}><option value="independent">{t.independent}</option><option value="guided">{t.guided}</option></select>
    <button type="submit">{a.step}</button><p>{a.pendingComparison}</p>
   </fieldset></form>:branch.comparison&&<div className="detroid-table"><table><caption>{a.comparison}</caption><thead><tr><th scope="col">{t.journey.unknownMetric}</th><th scope="col">{a.original}</th><th scope="col">{a.alternative}</th><th scope="col">{a.difference}</th></tr></thead><tbody>{branch.comparison.map(row=><tr key={row.metric}><th scope="row">{metric(row.metric)}</th><td>{row.original}</td><td>{row.alternative}</td><td>{row.difference>0?'+':''}{row.difference}</td></tr>)}</tbody></table><p>{a.comparisonNotice}</p></div>}
  </section>}
 </section>;
}
