'use client';
import LocalizedClient from "./localization/client";
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {choiceEligible,replay,type Command,type Scenario} from '../../lib/detroid/engine';
import {publicDemoCommands,publicTreeCounts} from '../../lib/prisma-public-demo';
import {PUBLIC_EXPANDED_PRESETS,PUBLIC_NODE_COMPETENCIES,publicCompetencyScores,publicImpactSignals} from '../../lib/prisma-public-expanded';
import './public-decision-explorer.css';
import { Button } from "../ui";

type Props={scenario:Scenario;layout:Record<string,{x:number;y:number;title:string;description:string}>;copy:Record<string,string>};
const WIDTH=2040,HEIGHT=1000,NODE_W=190,NODE_H=138;

export default function PublicDecisionExplorer({scenario,layout,copy:t}:Props){
 const marker=useId().replace(/:/g,''),viewport=useRef<HTMLDivElement>(null);
 const [commands,setCommands]=useState<Command[]>([]),[selected,setSelected]=useState<string|null>(null);
 const [zoom,setZoom]=useState(.7),[error,setError]=useState(false);
 useEffect(()=>{
  const el=viewport.current;if(!el)return;
  const update=()=>setZoom(Math.max(.15,Math.min(1,(el.clientWidth-24)/WIDTH)));
  update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();
 },[]);
 const state=useMemo(()=>replay(scenario,commands),[scenario,commands]);
 const counts=publicTreeCounts(scenario),current=scenario.nodes.find(n=>n.id===state.node)!;
 const skills=useMemo(()=>publicCompetencyScores(commands),[commands]);
 const impact=useMemo(()=>publicImpactSignals(state.metrics),[state.metrics]);
 const inspected=scenario.nodes.find(n=>n.id===(selected??state.node))??current;
 const visited=new Set(state.events.map(e=>e.node).concat(state.node));
 const active=new Set(state.events.map(e=>e.node+':'+e.choice));
 function reset(){setCommands([]);setSelected(null);setError(false);}
 function preset(key:keyof typeof PUBLIC_EXPANDED_PRESETS){setCommands(publicDemoCommands(scenario,PUBLIC_EXPANDED_PRESETS[key]));setSelected(null);setError(false);}
 function decide(choice:string){
  try{const next=[...commands,{requestId:'public-'+commands.length,node:state.node,choice,reason:'Recorrido de demostración pública con datos ficticios.',confidence:60,assistance:'independent' as const}];replay(scenario,next);setCommands(next);setSelected(null);setError(false);}catch{setError(true);}
 }
 function fit(){if(viewport.current)setZoom(Math.max(.15,Math.min(1,(viewport.current.clientWidth-24)/WIDTH)));}
 return <LocalizedClient><section id="arbol-interactivo" className="public-prisma-tree" aria-labelledby="public-prisma-tree-title">
  <header className="ppt-heading"><span className="ppt-badge">{t.badge}</span><h2 id="public-prisma-tree-title">{t.title}</h2><p>{t.intro}</p><p className="ppt-note">{t.note}</p></header>
  <div className="ppt-toolbar"><div className="ppt-presets" role="group" aria-label={t.history}>
   <Button variant="secondary" onClick={()=>preset('investigate')}>{t.investigate}</Button><Button variant="secondary" onClick={()=>preset('promise')}>{t.promise}</Button><Button variant="secondary" onClick={()=>preset('recover')}>{t.recover}</Button><Button variant="secondary" onClick={reset}>{t.reset}</Button>
  </div><div className="ppt-zoom" role="group" aria-label={t.fit}><Button variant="secondary" onClick={()=>setZoom(z=>Math.max(.15,z-.15))} aria-label={t.zoomOut}>−</Button><output>{Math.round(zoom*100)}%</output><Button variant="secondary" onClick={()=>setZoom(z=>Math.min(1.5,z+.15))} aria-label={t.zoomIn}>+</Button><Button variant="secondary" onClick={fit}>{t.fit}</Button></div></div>
  <p className="ppt-hint">{t.hint}</p>
  <div ref={viewport} className="ppt-viewport" tabIndex={0} role="region" aria-label={t.canvas}>
   <div style={{width:WIDTH*zoom,height:HEIGHT*zoom}}><div className="ppt-board" style={{width:WIDTH,height:HEIGHT,transform:`scale(${zoom})`}}>
    <svg className="ppt-links" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true"><defs><marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7" fill="context-stroke"/></marker></defs>
     {scenario.nodes.flatMap(n=>n.choices.map((c,i)=>{const a=layout[n.id],b=layout[c.next];const sy=a.y+25+i*24,ty=b.y+NODE_H/2;return <path key={n.id+c.id} d={`M${a.x+NODE_W} ${sy} C${a.x+NODE_W+32} ${sy},${b.x-32} ${ty},${b.x} ${ty}`} className={'ppt-link'+(['team_impact','business'].includes(c.next)?' ppt-team-link':'')+(['recover','followup'].includes(c.next)?' ppt-recovery-link':'')+(active.has(n.id+':'+c.id)?' active':'')} markerEnd={`url(#${marker})`}/>;}))}
     {scenario.nodes.flatMap(n=>n.choices.flatMap(c=>(c.later??[]).map((e,i)=>{const a=layout[n.id],b=layout[e.at];const source=state.events.find(ev=>ev.node===n.id&&ev.choice===c.id);const observed=!!source&&state.events.some(ev=>ev.triggered.includes(source.sequence+'-'+i));return <path key={n.id+c.id+'effect'+i} d={`M${a.x+NODE_W/2} ${a.y} C${a.x+NODE_W/2} ${Math.max(18,Math.min(a.y,b.y)-65)},${b.x+NODE_W/2} ${Math.max(18,Math.min(a.y,b.y)-65)},${b.x+NODE_W/2} ${b.y}`} className={'ppt-effect'+(observed?' observed':'')} markerEnd={`url(#${marker})`}/>;})))}
    </svg>
    {scenario.nodes.map(n=><button type="button" key={n.id} className={'ppt-node'+(visited.has(n.id)?' visited':'')+(n.id===state.node?' current':'')+(n.id==='recovery'?' recovery':'')+(n.terminal?' terminal':'')} style={{left:layout[n.id].x,top:layout[n.id].y,width:NODE_W,minHeight:NODE_H}} aria-pressed={selected===n.id} onClick={()=>setSelected(n.id)}><span className="ppt-node-dot" aria-hidden="true"/><strong>{layout[n.id].title}</strong><small>{layout[n.id].description}</small></button>)}
    <span className="ppt-effect-label" style={{left:800,top:28}}>{t.delayed}</span>
    <span className="ppt-team-label" style={{left:1380,top:40}}>{t.teamSignal}</span>
   </div></div>
  </div>
  <div className="ppt-legend"><span><i className="mint"/>{t.chosen}</span><span><i/>{t.alternative}</span><span><i className="coral"/>{t.delayed}</span><span><i className="gold"/>{t.recovery}</span></div>
  <div className="ppt-body"><div className="ppt-player" aria-live="polite" aria-atomic="false">
   <small>{state.finished?t.finished:t.current}</small><h3>{current.title}</h3>
   {!state.finished?<fieldset><legend>{t.choices}</legend>{current.choices.map(c=><Button variant="secondary" key={c.id} disabled={!choiceEligible(c,state.metrics)} onClick={()=>decide(c.id)}>{c.label}{!choiceEligible(c,state.metrics)&&<small>{t.locked}</small>}</Button>)}</fieldset>:<><p>{t.conclusion}</p><Button variant="secondary" onClick={reset}>{t.newAttempt}</Button></>}
   {error&&<p role="alert">{t.error}</p>}
   {selected&&<aside className="ppt-inspection"><strong>{t.inspect}</strong><p>{inspected.title}</p><p>{layout[inspected.id].description}</p><p><b>{t.skills}:</b> {(PUBLIC_NODE_COMPETENCIES[inspected.id]??[]).join(' · ')}</p><Button variant="secondary" onClick={()=>setSelected(null)}>{t.close}</Button></aside>}
  </div><aside className="ppt-results"><h3>{t.metrics}</h3><div className="ppt-metrics">{(['trust','capacity','risk'] as const).map(k=>{const delta=state.metrics[k]-scenario.initial[k];return <div key={k}><span>{t[k]}</span><strong>{state.metrics[k]}</strong><small className="ppt-metric-delta" title={t.summary}>Δ {delta>0?'+':''}{delta}</small></div>;})}</div>
   <p>{commands.length===0?t.choices:state.events.some(e=>e.triggered.length)?t.future:state.pending.length?t.waiting:t.noEffects}</p>
   <div className="ppt-impact-signals"><div><span>{t.teamSignal}</span><strong>{impact.team}/100</strong></div><div><span>{t.businessSignal}</span><strong>{impact.business}/100</strong></div></div>
   <h4 className="ppt-skills-title">{t.competencies}</h4><div className="ppt-skills">{Object.entries(skills).map(([name,score])=><div key={name} className="ppt-skill"><label>{name}<strong>{score}/100</strong></label><meter min={0} max={100} value={score} aria-label={name}/></div>)}</div>
   <p className="ppt-simulation-note">{t.simulated}</p>
   <details><summary>{t.history} ({commands.length})</summary>{commands.length===0?<p className="ppt-empty-history">{t.choices}</p>:<ol>{state.events.map(e=><li key={e.requestId}>{scenario.nodes.find(n=>n.id===e.node)?.choices.find(c=>c.id===e.choice)?.label}{e.triggered.length>0&&<strong> · {t.delayed}</strong>}</li>)}</ol>}</details>
  </aside></div>
  <footer className="ppt-footer"><div><strong>{counts.situations} {t.situations} · {counts.alternatives} {t.alternatives} · {counts.endings} {t.endings}</strong><p>{t.countsNote}</p></div><div className="ppt-cta"><Link prefetch={false} href="/login?modo=registro">{t.cta} →</Link><Link prefetch={false} href="/detroid/temporadas">{t.personal} →</Link></div></footer>
 </section></LocalizedClient>;
}
