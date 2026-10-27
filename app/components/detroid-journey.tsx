'use client';

import {useEffect,useId,useRef,useState} from 'react';
import type {JourneyNavigationCopy} from '../../lib/localization/detroid-journey-navigation';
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
export default function DetroidJourney({journey,company,labels:t,lang,navigation,kind='original',forkSequence}:{journey:Journey;company:string;labels:JourneyLabels;lang:string;navigation?:JourneyNavigationCopy;kind?:'original'|'exploration';forkSequence?:number}){
 const heading=useId(),detail=useId();
 const viewport=useRef<HTMLDivElement>(null);
 const [zoom,setZoom]=useState(1),[selected,setSelected]=useState(journey.current);
 useEffect(()=>{
  const box=viewport.current;if(!box)return;
  const reveal=()=>{
   const button=box.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
   if(button){const rect=button.getBoundingClientRect(),parent=box.getBoundingClientRect();box.scrollBy({left:rect.left-parent.left-box.clientWidth/2+rect.width/2,top:0,behavior:'instant'});}
  };
  reveal();const resize=new ResizeObserver(reveal);resize.observe(box);
  return ()=>resize.disconnect();
 },[selected,zoom]);
 const node=journey.nodes.find(item=>item.id===selected)??journey.nodes.at(-1);
 const event=node?.decision;
 const selectedIndex=journey.nodes.findIndex(item=>item.id===node?.id);
 const forkNode=kind==='exploration'&&forkSequence!==undefined?journey.nodes.find(item=>item.decision?.sequence===forkSequence)??journey.nodes[forkSequence-1]:undefined;
 const origin=(item:Journey['nodes'][number])=>kind==='exploration'?(item.decision&&forkSequence!==undefined&&item.decision.sequence<forkSequence?'shared':'simulated'):'original';
 const status=(value:Journey['nodes'][number]['status'])=>value==='current'?t.current:value==='completed'?t.completed:t.visited;
 const label=(metric:string)=>t.metricNames[metric]??t.unknownMetric;
 const selectNode=(id:string,focus=false)=>{
  setSelected(id);
  const box=viewport.current;
  const button=box?.querySelector<HTMLButtonElement>(`[data-node-index="${journey.nodes.findIndex(item=>item.id===id)}"]`);
  if(button&&box){
   if(focus)button.focus({preventScroll:true});
   const rect=button.getBoundingClientRect(),parent=box.getBoundingClientRect();
   box.scrollBy({left:rect.left-parent.left-box.clientWidth/2+rect.width/2,top:0,behavior:'instant'});
  }
 };
 const center=()=>{
  selectNode(journey.current,true);
 };
 const fit=()=>{const width=viewport.current?.clientWidth??320;setZoom(Math.max(0.5,Math.min(1,(width-32)/Math.max(1,journey.nodes.length*240))));};
 return <section className="detroid-journey" data-kind={kind} aria-labelledby={heading} lang={lang}>
  <header>{navigation&&<p className="detroid-path-badge">{kind==='exploration'?navigation.exploration:navigation.original}</p>}<p>{t.simulated}: <strong>{company}</strong></p><h2 id={heading}>{t.title}</h2><p>{t.legend}</p>{navigation&&<p className="detroid-path-notice">{kind==='exploration'?navigation.explorationNotice:navigation.originalNotice}</p>}</header>
  <div className="detroid-controls" role="group" aria-label={t.title}>
   <button type="button" onClick={()=>setZoom(value=>Math.max(0.5,value-0.25))} disabled={zoom<=0.5}>{t.zoomOut}</button>
   <output aria-live="polite">{Math.round(zoom*100)}%</output>
   <button type="button" onClick={()=>setZoom(value=>Math.min(2,value+0.25))} disabled={zoom>=2}>{t.zoomIn}</button>
   <button type="button" onClick={fit}>{t.fit}</button><button type="button" onClick={center}>{t.back}</button>
  </div>
  {navigation&&<div className="detroid-node-navigation" role="group" aria-label={navigation.navigation}>
   <button type="button" disabled={selectedIndex<=0} onClick={()=>selectNode(journey.nodes[selectedIndex-1].id,true)}>{navigation.previous}</button>
   <p>{navigation.selected}: {selectedIndex+1} · {journey.nodes.length} {navigation.visible}</p>
   <button type="button" disabled={selectedIndex>=journey.nodes.length-1} onClick={()=>selectNode(journey.nodes[selectedIndex+1].id,true)}>{navigation.next}</button>
   {forkNode&&<button type="button" onClick={()=>selectNode(forkNode.id,true)}>{navigation.fork} · {forkSequence}</button>}
  </div>}
  <nav className="detroid-overview" aria-label={t.title+' · '+t.text}>
   <ol>{journey.nodes.map((item,index)=><li key={item.id}><button type="button" aria-label={`${index+1} · ${status(item.status)}: ${item.title}`} aria-pressed={item.id===node?.id} aria-controls={detail} onClick={()=>selectNode(item.id,true)}><span aria-hidden="true">{index+1}</span><span>{item.title}</span></button></li>)}</ol>
  </nav>
  <div className="detroid-workspace">
  <div className="detroid-viewport" ref={viewport} tabIndex={0} aria-label={t.title}>
   <ol className="detroid-path" style={{fontSize:`${zoom}rem`}}>
    {journey.nodes.map((item,index)=><li key={item.id}>
     <button type="button" aria-current={item.id===journey.current?'step':undefined} aria-pressed={item.id===node?.id} aria-controls={detail} data-origin={origin(item)} data-node-index={index} onClick={()=>setSelected(item.id)} onKeyDown={event=>{
       const direction=getComputedStyle(event.currentTarget).direction==='rtl'?-1:1;
       const offset=event.key==='ArrowRight'?direction:event.key==='ArrowLeft'?-direction:0;
       const target=event.key==='Home'?0:event.key==='End'?journey.nodes.length-1:index+offset;
       if(offset||event.key==='Home'||event.key==='End'){
        event.preventDefault();selectNode(journey.nodes[Math.max(0,Math.min(journey.nodes.length-1,target))].id,true);
       }
      }}>
      <span>{index+1} · {status(item.status)}</span>{navigation&&kind==='exploration'&&<span className="detroid-node-origin">{origin(item)==='shared'?navigation.shared:navigation.simulated}</span>}<strong>{item.title}</strong>{item.decision&&<span>{item.decision.label}</span>}
     </button>
    </li>)}
   </ol>
  </div>
  <div className="detroid-detail" id={detail} aria-live="polite">
   <h3>{t.details}</h3><p>{node?.title}</p>
   {event?<><p><strong>{event.label}</strong></p><p>{t.reason}: {event.reason}</p><p>{t.confidence}: {event.confidence}% · {event.assistance==='guided'?t.guided:t.independent}</p>
    <h4>{t.metrics}</h4><dl>{Object.entries(event.before).map(([metric,before])=><div key={metric}><dt>{label(metric)}</dt><dd>{before} → {event.after[metric]}</dd></div>)}</dl>
    {event.effects.map(effect=><p key={effect.key}><button type="button" onClick={()=>selectNode(journey.nodes.find(item=>item.decision?.sequence===effect.causeSequence)?.id??journey.current,true)}>{t.cause} {effect.causeSequence}</button>: {Object.entries(effect.delta).map(([metric,delta])=>`${label(metric)} ${delta>0?'+':''}${delta}`).join(', ')}</p>)}
   </>:<p>{journey.finished?t.completed:t.current}</p>}
   {node?.id===journey.current&&journey.choices.length>0&&<><h4>{t.known}</h4><ul>{journey.choices.map(choice=><li key={choice.id}>{choice.label}</li>)}</ul></>}
  </div>
  </div>
  <details><summary>{t.text}</summary><ol>{journey.nodes.map(item=><li key={item.id}>{status(item.status)}: {item.title}{item.decision&&<> — {item.decision.label}. {t.reason}: {item.decision.reason}</>}</li>)}</ol></details>
  {!journey.edges.length&&<p>{t.empty}</p>}{journey.finished&&<p>{t.review}</p>}
 </section>;
}
