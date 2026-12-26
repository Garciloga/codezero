"use client";

import LocalizedClient from "./localization/client";
import {useMemo, useState} from "react";
import {ArrowLeft, GitBranch, RotateCcw, ScanSearch, Sparkles, TimerReset} from "lucide-react";
import {choiceEligible, replay, type Choice, type Command} from "../../lib/detroid/engine";
import {PUBLIC_EXPANDED_SCENARIO as SCENARIO, PUBLIC_EXPANDED_LAYOUT as LAYOUT,
  PUBLIC_EXPANDED_PRESETS, PUBLIC_NODE_COMPETENCIES, publicCompetencyScores, publicImpactSignals} from "../../lib/prisma-public-expanded";
import {publicDemoCommands} from "../../lib/prisma-public-demo";
import styles from "./client-demo-prisma-atlas.module.css";
import { Button } from "../ui";

const WIDTH=2040, HEIGHT=1000, NODE_WIDTH=192, NODE_HEIGHT=112;
type Props={commands:Command[];onCommands:(commands:Command[])=>void;month:number;personName:string};
function nextCommand(stateNode:string,choice:string,length:number):Command{
  return {requestId:"prisma2-"+length,node:stateNode,choice,reason:"Decisión ficticia tomada dentro del recorrido privado PRISMA 2.0.",confidence:60,assistance:"independent"};
}
function deltaLabel(value:number){return (value>0?"+":"")+value;}
function sumTriggered(commands:Command[]){
  const state=replay(SCENARIO,commands);
  return state.events.reduce((sum,event)=>sum+event.triggered.length,0);
}

export default function ClientDemoPrismaAtlas({commands,onCommands,month,personName}:Props){
  const [zoom,setZoom]=useState(.55);
  const [inspect,setInspect]=useState<string|null>(null);
  const [error,setError]=useState("");
  const [focusChoice,setFocusChoice]=useState<string|null>(null);
  const state=useMemo(()=>replay(SCENARIO,commands),[commands]);
  const active=SCENARIO.nodes.find(n=>n.id===state.node)!;
  const inspected=SCENARIO.nodes.find(n=>n.id===(inspect??state.node))??active;
  const visited=new Set([SCENARIO.start,state.node,...state.events.map(e=>e.node)]);
  const selected=new Set(state.events.map(e=>e.node+":"+e.choice));
  const impacts=publicCompetencyScores(commands);
  const business=publicImpactSignals(state.metrics);
  const available=active.choices.filter(choice=>choiceEligible(choice,state.metrics));
  const alternative=available.find(c=>c.id===focusChoice)??available[0]??null;
  const hypothetical=useMemo(()=>{
    if(!alternative)return null;
    try{return replay(SCENARIO,[...commands,nextCommand(state.node,alternative.id,commands.length)]);}
    catch{return null;}
  },[commands,alternative,state.node]);
  function apply(choice:Choice){
    try{
      const next=[...commands,nextCommand(state.node,choice.id,commands.length)];
      replay(SCENARIO,next);
      onCommands(next);setFocusChoice(null);setInspect(null);setError("");
    }catch{setError("La rama no se pudo reproducir con el motor. Reinicia la simulación.");}
  }
  function preset(key:keyof typeof PUBLIC_EXPANDED_PRESETS){
    try{onCommands(publicDemoCommands(SCENARIO,PUBLIC_EXPANDED_PRESETS[key]));setInspect(null);setFocusChoice(null);setError("");}
    catch{setError("La ruta de ejemplo no está disponible en esta versión.");}
  }
  const decisions=SCENARIO.nodes.reduce((total,n)=>total+n.choices.length,0);
  const deferred=SCENARIO.nodes.reduce((total,n)=>total+n.choices.reduce((sum,c)=>sum+(c.later?.length??0),0),0);
  return <LocalizedClient><div className={styles.atlas}>
    <div className={styles.heading}>
      <div><span className={styles.eyebrow}>DETROID · PRISMA · MOTOR CAUSAL REAL</span>
        <h3>Árbol avanzado de decisiones</h3>
        <p>Explora las decisiones de {personName} en un caso ficticio. Las alternativas, restricciones y consecuencias diferidas se reproducen con el motor Detroid existente.</p>
      </div>
      <div className={styles.figures}>
        <span><strong>{SCENARIO.nodes.length}</strong> situaciones</span>
        <span><strong>{decisions}</strong> alternativas</span>
        <span><strong>{deferred}</strong> efectos diferidos</span>
      </div>
    </div>
    <div className={styles.toolbar}>
      <div className={styles.presets} role="group" aria-label="Rutas de demostración">
        <Button variant="secondary" onClick={()=>preset("investigate")}>Ruta: investigar</Button>
        <Button variant="secondary" onClick={()=>preset("promise")}>Ruta: prometer</Button>
        <Button variant="secondary" onClick={()=>preset("recover")}>Ruta: recuperar</Button>
        <Button variant="secondary" onClick={()=>{onCommands([]);setFocusChoice(null);setInspect(null);setError("");}}><RotateCcw size={14}/> Reiniciar árbol</Button>
      </div>
      <div className={styles.zoom} role="group" aria-label="Zoom del árbol">
        <Button variant="secondary" aria-label="Alejar árbol" onClick={()=>setZoom(z=>Math.max(.2,+(z-.1).toFixed(2)))}>−</Button>
        <output aria-live="polite">{Math.round(zoom*100)}%</output>
        <Button variant="secondary" aria-label="Acercar árbol" onClick={()=>setZoom(z=>Math.min(1.2,+(z+.1).toFixed(2)))}>+</Button>
        <Button variant="secondary" onClick={()=>setZoom(.55)}><ScanSearch size={15}/> Ajustar</Button>
      </div>
    </div>
    <div className={styles.legend}><span>Ruta transitada</span><span>Rama disponible</span><span>Efecto diferido</span><span>Conexión entre nodos</span></div>
    <div className={styles.viewport} role="region" aria-label="Mapa panorámico interactivo de decisiones" tabIndex={0}>
      <div style={{width:WIDTH*zoom,height:HEIGHT*zoom}}>
        <div className={styles.board} style={{width:WIDTH,height:HEIGHT,transform:"scale("+zoom+")"}}>
          <svg className={styles.edges} viewBox={"0 0 "+WIDTH+" "+HEIGHT} aria-label="Conexiones causales del árbol" role="img">
            {SCENARIO.nodes.flatMap(node=>node.choices.map((choice,i)=>{
              const a=LAYOUT[node.id],b=LAYOUT[choice.next]; const y=a.y+18+i*27,dy=b.y+NODE_HEIGHT/2;
              const path="M"+(a.x+NODE_WIDTH)+" "+y+" C"+(a.x+NODE_WIDTH+33)+" "+y+", "+(b.x-33)+" "+dy+", "+b.x+" "+dy;
              return <path key={node.id+":"+choice.id} d={path} fill="none" stroke={selected.has(node.id+":"+choice.id)?"#66f2b5":"#80a694"}
                strokeWidth={selected.has(node.id+":"+choice.id)?4:1.8} opacity={selected.has(node.id+":"+choice.id)?1:.56}/>;
            }))}
            {SCENARIO.nodes.flatMap(node=>node.choices.flatMap(choice=>(choice.later??[]).map((effect,index)=>{
              const a=LAYOUT[node.id],b=LAYOUT[effect.at];
              const on=state.events.some(event=>event.node===node.id&&event.choice===choice.id);
              const d="M"+(a.x+NODE_WIDTH/2)+" "+a.y+" C"+(a.x+NODE_WIDTH/2)+" "+Math.max(10,Math.min(a.y,b.y)-46)+", "+(b.x+NODE_WIDTH/2)+" "+Math.max(10,Math.min(a.y,b.y)-46)+", "+(b.x+NODE_WIDTH/2)+" "+b.y;
              return <path key={node.id+":"+choice.id+":later:"+index} d={d} fill="none" stroke={on?"#ffd18a":"#c18e60"}
                strokeWidth={on?3:1.6} strokeDasharray="7 6" opacity={on?1:.6}/>;
            })))}
          </svg>
          {SCENARIO.nodes.map(node=>{
            const loc=LAYOUT[node.id],current=node.id===state.node,done=visited.has(node.id);
            return <button key={node.id} type="button" onClick={()=>setInspect(node.id)}
              aria-current={current?"step":undefined}
              className={styles.node+(current?" "+styles.current:"")+(done?" "+styles.visited:"")+(inspect===node.id?" "+styles.inspected:"")}
              style={{left:loc.x,top:loc.y,width:NODE_WIDTH,minHeight:NODE_HEIGHT}}>
              <span>{node.id} · {node.terminal?"Cierre":current?"Situación activa":done?"Visitada":"Alternativa"}</span>
              <strong>{LAYOUT[node.id].title}</strong>
              <small>{LAYOUT[node.id].description}</small>
            </button>;
          })}
        </div>
      </div>
    </div>
    <div className={styles.bottom}>
      <div className={styles.story}>
        <span className={styles.eyebrow}>CAPÍTULO {state.events.length+1} · MES {month+1}/24</span>
        <h4>{state.finished?"Recorrido completado":active.title}</h4>
        <p>{state.finished?"Se puede reiniciar para explorar otro desenlace o comparar la historia recorrida.":"Elige una acción para avanzar por el árbol. El estado se recalcula con el motor y se comparte con las demás vistas ficticias."}</p>
        {available.length>0&&<div className={styles.options}>{available.map(choice=><button type="button" key={choice.id} className={focusChoice===choice.id?styles.focusedChoice:styles.option}
          onClick={()=>setFocusChoice(choice.id)}>{choice.label}</button>)}</div>}
        {alternative&&hypothetical&&<div className={styles.preview}>
          <strong><GitBranch size={15}/> ¿Qué pasaría si eliges «{alternative.label}»?</strong>
          <p>Siguiente etapa: {SCENARIO.nodes.find(n=>n.id===alternative.next)?.title}</p>
          <div className={styles.metrics}>
            {Object.entries(state.metrics).map(([key,value])=><span key={key}>{key==="trust"?"Confianza":key==="capacity"?"Capacidad":"Riesgo"}:
              <b>{value} → {hypothetical.metrics[key]} ({deltaLabel(hypothetical.metrics[key]-value)})</b></span>)}
          </div>
          <p className={styles.small}>Comparación inmediata de dos estados simulados. Las consecuencias futuras se activan solo al alcanzar su nodo correspondiente.</p>
          <button type="button" className={styles.commit} onClick={()=>apply(alternative)}>Confirmar decisión <GitBranch size={16}/></button>
        </div>}
        {state.finished&&<button type="button" className={styles.commit} onClick={()=>onCommands([])}><RotateCcw size={15}/> Probar otra ruta</button>}
        {error&&<p className={styles.error} role="alert">{error}</p>}
      </div>
      <aside className={styles.diagnostics}>
        <h4><Sparkles size={18}/> Impacto del caso simulado</h4>
        <div className={styles.metrics}><span>Confianza <b>{state.metrics.trust}</b></span><span>Capacidad <b>{state.metrics.capacity}</b></span>
          <span>Riesgo <b>{state.metrics.risk}</b></span><span>Equipo <b>{business.team}</b></span><span>Negocio <b>{business.business}</b></span></div>
        <h4>Competencias vinculadas</h4>
        {Object.entries(impacts).map(([name,value])=><div key={name} className={styles.skill}><span>{name}</span><strong>{value}%</strong></div>)}
        <p className={styles.small}><TimerReset size={14}/> Efectos diferidos activados: {sumTriggered(commands)} · Pendientes: {state.pending.length}</p>
        <h4>Historial causal</h4>
        <ol className={styles.history}>{state.events.slice(-8).map(event=><li key={event.requestId}>
          <strong>{SCENARIO.nodes.find(n=>n.id===event.node)?.choices.find(c=>c.id===event.choice)?.label}</strong>
          <small>{event.triggered.length>0?event.triggered.length+" efectos anteriores activados":"Consecuencia directa"}</small>
        </li>)}</ol>
        <button type="button" className={styles.back} disabled={!commands.length} onClick={()=>{onCommands(commands.slice(0,-1));setInspect(null);setFocusChoice(null);}}><ArrowLeft size={15}/> Retroceder decisión</button>
      </aside>
    </div>
    {inspect&&<div className={styles.inspect} role="status"><strong>{LAYOUT[inspected.id].title}</strong><span>{inspected.title}</span>
      <span>Competencias: {(PUBLIC_NODE_COMPETENCIES[inspected.id]??[]).join(", ")||"Sin asignación"} · {inspected.choices.length} alternativas</span>
      <Button variant="secondary" onClick={()=>setInspect(null)}>Cerrar detalle</Button></div>}
    <p className={styles.small}>24 situaciones provenientes del escenario público existente. Ni el árbol ni sus puntajes son una evaluación real de personas; los indicadores son exclusivamente del caso.</p>
  </div></LocalizedClient>;
}
