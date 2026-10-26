'use client';

import {useId,useRef,useState} from 'react';
import type {Journey} from '../../lib/detroid/retrospective';
import './detroid-journey.css';

/** All copy comes from the parent's locale. Only authorized Journey crosses the
 * server boundary: never pass Scenario, pending effects or another user's data. */
export type JourneyLabels={
 title:string;simulated:string;current:string;visited:string;completed:string;
 zoomIn:string;zoomOut:string;fit:string;back:string;details:string;reason:string;
 confidence:string;guided:string;independent:string;metrics:string;cause:string;
 known:string;empty:string;text:string;legend:string;review:string;
 metricNames:Record<string,string>;unknownMetric:string;
};
export default function DetroidJourney({journey,company,labels:t,lang}:{journey:Journey;company:string;labels:JourneyLabels;lang:string}){
 const heading=useId(),detail=useId();
 const viewport=useRef<HTMLDivElement>(null),current=useRef<HTMLButtonElement>(null);
 const [zoom,setZoom]=useState(1),[selected,setSelected]=useState(journey.current);
 const node=journey.nodes.find(item=>item.id===selected)??journey.nodes.at(-1);
 const event=node?.decision;
 const status=(value:Journey['nodes'][number]['status'])=>value==='current'?t.current:value==='completed'?t.completed:t.visited;
 const label=(metric:string)=>t.metricNames[metric]??t.unknownMetric;
 const center=()=>{
  setSelected(journey.current);current.current?.focus({preventScroll:true});
  const button=current.current,box=viewport.current;
  if(button&&box){const rect=button.getBoundingClientRect(),parent=box.getBoundingClientRect();box.scrollBy({left:rect.left-parent.left-box.clientWidth/2+rect.width/2,top:0,behavior:'instant'});}
 };
 const fit=()=>{const width=viewport.current?.clientWidth??320;setZoom(Math.max(0.5,Math.min(1,(width-32)/Math.max(1,journey.nodes.length*240))));};
 return <section className="detroid-journey" aria-labelledby={heading} lang={lang}>
  <header><p>{t.simulated}: <strong>{company}</strong></p><h2 id={heading}>{t.title}</h2><p>{t.legend}</p></header>
  <div className="detroid-controls" role="group" aria-label={t.title}>
   <button type="button" onClick={()=>setZoom(value=>Math.max(0.5,value-0.25))} disabled={zoom<=0.5}>{t.zoomOut}</button>
   <output aria-live="polite">{Math.round(zoom*100)}%</output>
   <button type="button" onClick={()=>setZoom(value=>Math.min(2,value+0.25))} disabled={zoom>=2}>{t.zoomIn}</button>
   <button type="button" onClick={fit}>{t.fit}</button><button type="button" onClick={center}>{t.back}</button>
  </div>
  <div className="detroid-viewport" ref={viewport} tabIndex={0} aria-label={t.title}>
   <ol className="detroid-path" style={{fontSize:`${zoom}rem`}}>
    {journey.nodes.map((item,index)=><li key={item.id}>
     <button type="button" ref={item.id===journey.current?current:undefined} aria-current={item.id===journey.current?'step':undefined} aria-pressed={item.id===node?.id} aria-controls={detail} onClick={()=>setSelected(item.id)}>
      <span>{index+1} · {status(item.status)}</span><strong>{item.title}</strong>{item.decision&&<span>{item.decision.label}</span>}
     </button>
    </li>)}
   </ol>
  </div>
  <div className="detroid-detail" id={detail} aria-live="polite">
   <h3>{t.details}</h3><p>{node?.title}</p>
   {event?<><p><strong>{event.label}</strong></p><p>{t.reason}: {event.reason}</p><p>{t.confidence}: {event.confidence}% · {event.assistance==='guided'?t.guided:t.independent}</p>
    <h4>{t.metrics}</h4><dl>{Object.entries(event.before).map(([metric,before])=><div key={metric}><dt>{label(metric)}</dt><dd>{before} → {event.after[metric]}</dd></div>)}</dl>
    {event.effects.map(effect=><p key={effect.key}><button type="button" onClick={()=>setSelected(journey.nodes.find(item=>item.decision?.sequence===effect.causeSequence)?.id??journey.current)}>{t.cause} {effect.causeSequence}</button>: {Object.entries(effect.delta).map(([metric,delta])=>`${label(metric)} ${delta>0?'+':''}${delta}`).join(', ')}</p>)}
   </>:<p>{journey.finished?t.completed:t.current}</p>}
   {node?.id===journey.current&&journey.choices.length>0&&<><h4>{t.known}</h4><ul>{journey.choices.map(choice=><li key={choice.id}>{choice.label}</li>)}</ul></>}
  </div>
  <details><summary>{t.text}</summary><ol>{journey.nodes.map(item=><li key={item.id}>{status(item.status)}: {item.title}{item.decision&&<> — {item.decision.label}. {t.reason}: {item.decision.reason}</>}</li>)}</ol></details>
  {!journey.edges.length&&<p>{t.empty}</p>}{journey.finished&&<p>{t.review}</p>}
 </section>;
}
