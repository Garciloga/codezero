"use client";

import LocalizedClient from "./localization/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Compass, GitBranch, Layers3, Maximize2, RotateCcw, SearchCheck, ShieldCheck, Target, ZoomIn, ZoomOut } from "lucide-react";
import {
  DEMO_CAUSAL_CHOICES, DEMO_CAUSAL_DOMAINS, DEMO_CAUSAL_EDGES, DEMO_CAUSAL_NODES,
  DEMO_CAUSAL_PHASES, demoCausalSignals, demoNextLane, demoRouteNodes,
  type DemoCausalChoice, type DemoCausalNode, type DemoCausalStep,
} from "../../lib/client-demo-causal-mesh";
import styles from "./client-demo-causal-network.module.css";
import { Button } from "../ui";

const WIDTH=2600, HEIGHT=870, X_STEP=212, Y_STEP=106, LEFT=34, TOP=100, NODE_W=168, NODE_H=79;
const origins = [0,5,2] as const;
const contexts = [
  {label:"Operación de Customer Success",detail:"Un cliente escala una incidencia y el equipo debe decidir entre investigación, intervención y coordinación de recursos."},
  {label:"Transición de Mariana a Account Manager",detail:"Una ruta profesional depende de evidencia, negociación, formación, acompañamiento y decisiones acumuladas."},
  {label:"Cliente estratégico en riesgo",detail:"Soporte, Comercial, Customer Success y dirección comparten consecuencias que se manifiestan meses después."},
] as const;

type Props = { month: number; onMonthChange: (value:number)=>void; onChoice?: (value: string)=>void; onScenarioChange?: (value:number)=>void; onSignalsChange?: (value:{confianza:number;capacidad:number;riesgo:number;practica:number;decisiones:number})=>void; };
type EdgeMode = "todas" | "ruta" | "diferidas";

const position = (node: DemoCausalNode)=>({x:LEFT+node.phase*X_STEP,y:TOP+node.lane*Y_STEP});

export default function ClientDemoCausalNetwork({month,onMonthChange,onChoice,onScenarioChange,onSignalsChange}:Props){
  const [scenario,setScenario]=useState(0);
  const [history,setHistory]=useState<DemoCausalStep[]>([]);
  const [inspectId,setInspectId]=useState<string|null>(null);
  const [mode,setMode]=useState<EdgeMode>("todas");
  const [scale,setScale]=useState(.76);
  const viewport=useRef<HTMLDivElement>(null);
  const route=useMemo(()=>demoRouteNodes(origins[scenario],history),[scenario,history]);
  const visited=new Set(route);
  const complete=history.length>=DEMO_CAUSAL_PHASES.length;
  const phase=Math.min(history.length,DEMO_CAUSAL_PHASES.length-1);
  const lane=history.reduce((current,step)=>demoNextLane(current,step.choice),origins[scenario] as number);
  const nextNode=DEMO_CAUSAL_NODES.find(node=>node.phase===phase&&node.lane===lane)??DEMO_CAUSAL_NODES[0];
  const inspection=DEMO_CAUSAL_NODES.find(node=>node.id===inspectId)??nextNode;
  const signals=demoCausalSignals(history);
  const incoming=DEMO_CAUSAL_EDGES.filter(edge=>edge.to===inspection.id);
  const outgoing=DEMO_CAUSAL_EDGES.filter(edge=>edge.from===inspection.id);
  const activeEdges=new Set(history.map(step=>{
    const from="fase-"+(step.phase+1)+"-area-"+(step.lane+1);
    const to="fase-"+(step.phase+2)+"-area-"+(demoNextLane(step.lane,step.choice)+1);
    return from+"|"+to;
  }));

  useEffect(()=>{
    const element=viewport.current;
    if(!element)return;
    const resize=()=>setScale(Math.max(.72,Math.min(1,(element.clientWidth-12)/WIDTH)));
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(element);
    return ()=>observer.disconnect();
  },[]);
  function choose(value:DemoCausalChoice){
    if(complete||(signals.riesgo>=65&&value==="escalar"))return;
    const next:DemoCausalStep={phase:history.length,lane,choice:value};
    const nextHistory=[...history,next];
    setHistory(nextHistory);
    onSignalsChange?.({...demoCausalSignals(nextHistory),decisiones:nextHistory.length});
    onMonthChange(Math.min(11,history.length+1));
    onChoice?.(value);
    const futureLane=demoNextLane(lane,value);
    setInspectId("fase-"+Math.min(12,history.length+2)+"-area-"+(futureLane+1));
  }
  function back(){
    const previous=history.slice(0,-1);
    setHistory(previous);setInspectId(null);
    onSignalsChange?.({...demoCausalSignals(previous),decisiones:previous.length});
  }
  function reset(nextScenario=scenario){
    setScenario(nextScenario);setHistory([]);setInspectId(null);setMode("todas");onScenarioChange?.(nextScenario);onSignalsChange?.({...demoCausalSignals([]),decisiones:0});onMonthChange(11);
  }
  const connected =new Set([...incoming.map(edge=>edge.from),...outgoing.map(edge=>edge.to)]);
  const causalDeferred=history.filter(step=>step.phase<=history.length-4);
  return <LocalizedClient><section className={styles.root} aria-label="Red causal interactiva de PRISMA">
    <div className={styles.head}>
      <div><span className={styles.kicker}><GitBranch size={15}/> RED CAUSAL · DEMOSTRACIÓN PRIVADA</span>
        <h3>84 situaciones y decisiones entrelazadas durante 12 meses</h3>
        <p>357 relaciones: decisiones inmediatas, efectos que reaparecen meses después y vínculos entre departamentos, competencias y soluciones de Garciloga.</p>
      </div>
      <div className={styles.counts}><span><strong>{DEMO_CAUSAL_NODES.length}</strong> situaciones</span><span><strong>{DEMO_CAUSAL_EDGES.length}</strong> conexiones</span><span><strong>{history.length}/12</strong> capítulos resueltos</span></div>
    </div>
    <div className={styles.scenarios} role="group" aria-label="Historia empresarial">
      {contexts.map((context,index)=><Button variant="secondary" key={context.label} aria-pressed={scenario===index} onClick={()=>reset(index)}>{context.label}</Button>)}
    </div>
    <p className={styles.context}>{contexts[scenario].detail}</p>
    <div className={styles.controls}>
      <div className={styles.filters} role="group" aria-label="Mostrar conexiones">
        {([{id:"todas",label:"Red completa"},{id:"ruta",label:"Mi recorrido"},{id:"diferidas",label:"Efectos diferidos"}] as const).map(item=>
          <Button variant="secondary" key={item.id} aria-pressed={mode===item.id} onClick={()=>setMode(item.id)}>{item.label}</Button>)}
      </div>
      <div className={styles.zoom} role="group" aria-label="Escala del árbol">
        <Button variant="secondary" onClick={()=>setScale(v=>Math.max(.22,v-.12))} aria-label="Alejar árbol"><ZoomOut size={15}/></Button>
        <output aria-label="Zoom actual">{Math.round(scale*100)}%</output>
        <Button variant="secondary" onClick={()=>setScale(v=>Math.min(1.5,v+.12))} aria-label="Acercar árbol"><ZoomIn size={15}/></Button>
        <Button variant="secondary" onClick={()=>setScale(Math.max(.22,Math.min(1,(viewport.current?.clientWidth??900)/WIDTH)))} aria-label="Ajustar árbol a pantalla"><Maximize2 size={15}/></Button>
      </div>
    </div>
    <div className={styles.legend}>
      <span><i className={styles.legendRoute}/> Ruta tomada</span><span><i className={styles.legendImmediate}/> Alternativas inmediatas</span>
      <span><i className={styles.legendDeferred}/> Consecuencia diferida</span><span><i className={styles.legendSelected}/> Nodo seleccionado</span>
    </div>

    <div className={styles.canvasWrap} ref={viewport} tabIndex={0} role="region" aria-label="Árbol causal panorámico desplazable con 84 nodos">
      <div className={styles.scaleFrame} style={{width:WIDTH*scale,height:HEIGHT*scale}}>
        <div className={styles.board} style={{width:WIDTH,height:HEIGHT,transform:"scale("+scale+")"}}>
          <div className={styles.phaseHeaders}>{DEMO_CAUSAL_PHASES.map((name,index)=><div key={name} className={styles.phaseHead} style={{left:LEFT+index*X_STEP-2}}>
            <span>M{index+1}</span><strong>{name}</strong></div>)}</div>
          <svg className={styles.edges} width={WIDTH} height={HEIGHT} viewBox={"0 0 "+WIDTH+" "+HEIGHT} aria-hidden="true">
            <defs><marker id="demo-mesh-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#5d918a"/></marker></defs>
            {DEMO_CAUSAL_EDGES.map(edge=>{
              const source=DEMO_CAUSAL_NODES.find(node=>node.id===edge.from)!;
              const dest=DEMO_CAUSAL_NODES.find(node=>node.id===edge.to)!;
              const a=position(source),b=position(dest);
              const sx=a.x+NODE_W,sy=a.y+NODE_H/2,tx=b.x,ty=b.y+NODE_H/2;
              const active=activeEdges.has(edge.from+"|"+edge.to);
              const selected=edge.from===inspection.id||edge.to===inspection.id;
              const show=mode==="todas"||(mode==="ruta"&&active)||(mode==="diferidas"&&edge.kind==="diferida");
              return <path key={edge.id}
                d={"M"+sx+" "+sy+" C"+(sx+38)+" "+sy+","+(tx-39)+" "+ty+","+tx+" "+ty}
                className={[
                  styles.edge,edge.kind==="diferida"?styles.deferred:styles.immediate,
                  active?styles.edgeActive:"",selected?styles.edgeSelected:"",show?"":styles.edgeHidden,
                ].join(" ")}
                markerEnd={selected||active?"url(#demo-mesh-arrow)":undefined}/>;
            })}
          </svg>
          {DEMO_CAUSAL_NODES.map(node=>{
            const p=position(node),isSelected=inspection.id===node.id,isVisited=visited.has(node.id);
            const isCurrent=nextNode.id===node.id&&!complete;
            return <button type="button" key={node.id}
              className={[styles.node,isSelected?styles.nodeSelected:"",isVisited?styles.nodeVisited:"",isCurrent?styles.nodeCurrent:"",node.phase===month?styles.nodeMonth:"",
                mode==="ruta"&&!isVisited&&!connected.has(node.id)?styles.nodeDimmed:""].join(" ")}
              style={{left:p.x,top:p.y,width:NODE_W,height:NODE_H,borderLeftColor:DEMO_CAUSAL_DOMAINS[node.lane].color}}
              onClick={()=>{setInspectId(node.id);onMonthChange(node.phase);}}
              aria-pressed={isSelected} aria-label={"Mes "+(node.phase+1)+" · "+node.title+(isVisited?" · Ruta explorada":"")}>
              <span>{node.domain}<span>M{node.phase+1}</span></span><strong>{DEMO_CAUSAL_PHASES[node.phase]}</strong>
              <small>{node.competency}</small>
            </button>;
          })}
        </div>
      </div>
    </div>
    <p className={styles.scrollHint}><Compass size={14}/> Arrastra la barra horizontal del mapa, usa zoom o elige una situación para examinar sus consecuencias.</p>
    <div className={styles.inspectorLayout}>
      <article className={styles.inspector}>
        <span className={styles.kicker}><SearchCheck size={15}/> NODO SELECCIONADO · CAPÍTULO {inspection.phase+1}</span>
        <h4>{inspection.title}</h4>
        <p>{inspection.context}</p>
        <div className={styles.detailGrid}>
          <div><span>Competencia afectada</span><strong>{inspection.competency}</strong></div>
          <div><span>Módulo conectado</span><strong>{inspection.module}</strong></div>
          <div><span>Relaciones hacia adelante</span><strong>{outgoing.length} efectos</strong></div>
          <div><span>Antecedentes recibidos</span><strong>{incoming.length} vínculos</strong></div>
        </div>
        <div className={styles.future}>
          <strong><Layers3 size={16}/> Consecuencias conectadas</strong>
          <div className={styles.futureLinks}>{outgoing.slice(0,5).map(edge=>{
            const target=DEMO_CAUSAL_NODES.find(node=>node.id===edge.to)!;
            return <Button variant="secondary" key={edge.id} onClick={()=>{setInspectId(target.id);onMonthChange(target.phase);}}>
              <span>{edge.kind==="diferida"?"Efecto a meses posteriores":"Decisión siguiente"}</span>
              <b>{target.title}</b><ArrowRight size={14}/></Button>;
          })}</div>
        </div>
      </article>
      <aside className={styles.playbook}>
        <span className={styles.kicker}><Target size={15}/> MI HISTORIA DECISIONAL</span>
        <h4>{complete?"Recorrido finalizado":"Decisión "+(history.length+1)+" de 12"}</h4>
        <p>{complete?"Puedes volver para contrastar otra ruta.":nextNode.context}</p>
        {history.length>=3&&<p className={styles.inheritance}>La elección realizada tres capítulos antes ya está influyendo en los indicadores y prioridades de esta etapa.</p>}
        {!complete&&<div className={styles.choiceStack}>{DEMO_CAUSAL_CHOICES.map(item=><Button variant="secondary" key={item.id} onClick={()=>choose(item.id)} disabled={signals.riesgo>=65&&item.id==="escalar"}>
          <strong>{item.label}</strong><span>{signals.riesgo>=65&&item.id==="escalar"?"No disponible en este recorrido: primero debes disminuir el riesgo acumulado.":item.explanation}</span><ArrowRight size={15}/></Button>)}</div>}
        <div className={styles.meters}>
          {([{label:"Confianza del caso",value:signals.confianza},{label:"Capacidad del equipo",value:signals.capacidad},{label:"Riesgo del escenario",value:signals.riesgo},{label:"Práctica acumulada",value:signals.practica}] as const).map(metric=><div key={metric.label}>
            <div><span>{metric.label}</span><strong>{Math.round(metric.value)} / 100</strong></div>
            <div className={styles.meterTrack}><i style={{width:metric.value+"%"}}/></div>
          </div>)}
        </div>
        <p className={styles.delayNote}>Efectos diferidos activados por decisiones anteriores: {causalDeferred.length}. Los valores son exclusivamente ilustrativos.</p>
        <div className={styles.actionRow}>
          <Button variant="secondary" onClick={back} disabled={history.length===0}><ArrowLeft size={15}/> Volver</Button>
          <Button variant="secondary" onClick={()=>reset()}><RotateCcw size={15}/> Reiniciar</Button>
        </div>
      </aside>
    </div>
    <div className={styles.history}>
      <h4>Historia de decisiones y consecuencias</h4>
      {history.length===0?<p>Empieza por una decisión. Cada capítulo conectará nuevos departamentos, competencias y efectos diferidos.</p>:
      <div className={styles.historyRows}>{history.map((item,index)=><Button variant="secondary" key={index} onClick={()=>{setInspectId("fase-"+(item.phase+1)+"-area-"+(item.lane+1));onMonthChange(item.phase);}}>
        <span>Mes {index+1}</span><strong>{DEMO_CAUSAL_DOMAINS[item.lane].name}</strong>
        <small>{DEMO_CAUSAL_CHOICES.find(choice=>choice.id===item.choice)?.label}</small><ArrowRight size={14}/></Button>)}</div>}
    </div>
    <p className={styles.disclaimer}><ShieldCheck size={15}/> Modelo conceptual con datos sintéticos: esta red no reemplaza las rutas reales del motor PRISMA ni acredita competencias, desempeño, resultados financieros o decisiones de personal.</p>
  </section></LocalizedClient>;
}
