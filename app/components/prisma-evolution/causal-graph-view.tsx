'use client';
import LocalizedClient from "../localization/client";
import {useEffect,useMemo,useRef,useState} from 'react';
import styles from './causal-graph-view.module.css';
import {clampTreeZoom} from '../detroid/experience/tree-zoom';
import { Button } from "../../ui";

type Node={id:string;chapterTitle:string;stage:number;month:number;sequence:number;title:string;choice:string;kind:string};
type Edge={from:string;to:string;kind:'sequence'|'carry';crossChapter:boolean;basis?:'condition'|'observed-effect'};
type Graph={nodes:Node[];edges:Edge[];months:{month:number;stages:number[]}[];pendingByMonth:{month:number;count:number}[]};

const COL=190,ROW=78,PAD=24,W=160,H=54,MONTH_STEP=3;

/** Progressive, zoomable view of decisions already made; never renders unvisited futures. */
export default function CausalGraphView({attemptId,revision,apiPath='/api/prisma-evolution/season',graphView='graph'}:{attemptId:string;revision:number;apiPath?:'/api/prisma-evolution/season'|'/api/prisma-evolution/positions-qa';graphView?:'graph'|'complementary'}){
 const [graph,setGraph]=useState<Graph|null>(null),[error,setError]=useState<string|null>(null);
 const [months,setMonths]=useState(MONTH_STEP),[zoom,setZoom]=useState(1),[selected,setSelected]=useState<string|null>(null);
 const scroller=useRef<HTMLDivElement>(null);

 useEffect(()=>{let live=true;
  fetch(apiPath+'?id='+encodeURIComponent(attemptId)+'&view='+graphView,{cache:'no-store'})
   .then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error??'SEASON_UNAVAILABLE');return graphView==='complementary'?(d as {graph:Graph}).graph:d as Graph;})
   .then(g=>{if(live){setGraph(g);setError(null);}}).catch(e=>{if(live)setError((e as Error).message);});
  return()=>{live=false;};
 },[attemptId,revision,apiPath,graphView]);

 const lastMonth=graph?.months.at(-1)?.month??0;
 const view=useMemo(()=>{
  if(!graph)return null;
  const firstVisible=Math.max(1,lastMonth-months+1);
  const nodes=graph.nodes.filter(n=>n.month>=firstVisible);
  const minStage=nodes.length?Math.min(...nodes.map(n=>n.stage)):1;
  const pos=new Map(nodes.map(n=>[n.id,{x:PAD+(n.stage-minStage)*COL,y:PAD+(n.sequence-1)*ROW}]));
  const edges=graph.edges.filter(e=>pos.has(e.from)&&pos.has(e.to));
  const offscreen=graph.edges.filter(e=>e.kind==='carry'&&!pos.has(e.from)&&pos.has(e.to)).map(e=>e.to);
  const width=PAD*2+(nodes.length?Math.max(...nodes.map(n=>n.stage))-minStage:0)*COL+W;
  const height=PAD*2+Math.max(1,...nodes.map(n=>n.sequence))*ROW;
  return {nodes,edges,pos,offscreen:new Set(offscreen),width,height,firstVisible,minStage};
 },[graph,months,lastMonth]);

 const related=useMemo(()=>{
  const s=new Set<string>();if(!selected||!graph)return s;
  for(const e of graph.edges)if(e.kind==='carry'&&(e.from===selected||e.to===selected)){s.add(e.from);s.add(e.to);}
  return s;
 },[selected,graph]);

 function fit(){const el=scroller.current;if(el&&view)setZoom(clampTreeZoom((el.clientWidth-24)/view.width));}
 function showAll(){setMonths(Math.max(MONTH_STEP,lastMonth));setSelected(null);}
 function jump(fx:number,fy:number){const el=scroller.current;if(!el)return;
  el.scrollTo({left:fx*el.scrollWidth-el.clientWidth/2,top:fy*el.scrollHeight-el.clientHeight/2,behavior:'smooth'});}

 if(error)return <LocalizedClient><section className={styles.card}><p role="alert" className={styles.muted}>No fue posible cargar tu historial causal ({error}).</p></section></LocalizedClient>;
 if(!graph||!view)return <LocalizedClient><section className={styles.card} aria-busy="true"><p className={styles.muted}>Cargando historial causal…</p></section></LocalizedClient>;
 if(!graph.nodes.length)return <LocalizedClient><section className={styles.card}><h2 className={styles.title}>Tu historial causal</h2><p className={styles.muted}>Aún no hay decisiones registradas.</p></section></LocalizedClient>;
 const sel=graph.nodes.find(n=>n.id===selected);
 const causes=sel?graph.edges.filter(e=>e.kind==='carry'&&e.to===sel.id).map(e=>graph.nodes.find(n=>n.id===e.from)!).filter(Boolean):[];
 const effects=sel?graph.edges.filter(e=>e.kind==='carry'&&e.from===sel.id).map(e=>graph.nodes.find(n=>n.id===e.to)!).filter(Boolean):[];
 const pending=graph.pendingByMonth.reduce((a,p)=>a+p.count,0);

 return <LocalizedClient><section className={styles.card} aria-labelledby="causal-title">
  <header className={styles.head}>
   <div><h2 id="causal-title" className={styles.title}>{graphView==='complementary'?'Tu árbol completo · 72 capítulos':'Tu árbol de decisiones · Historial causal'}</h2>
    <p className={styles.muted}>{graph.nodes.length} decisiones · {graph.edges.filter(e=>e.kind==='carry'&&e.crossChapter).length} consecuencias entre capítulos{pending>0?' · '+pending+' consecuencias aún por descubrir':''}</p></div>
   <div className={styles.tools} role="group" aria-label="Zoom">
    <Button variant="secondary" onClick={()=>setZoom(z=>clampTreeZoom(z/1.25))} aria-label="Alejar">−</Button>
    <output aria-live="polite">{Math.round(zoom*100)} %</output>
    <Button variant="secondary" onClick={()=>setZoom(z=>clampTreeZoom(z*1.25))} aria-label="Acercar">+</Button>
    <Button variant="secondary" onClick={()=>setZoom(1)}>100 %</Button>
    <Button variant="secondary" onClick={fit}>Ajustar mapa</Button>
    <Button variant="secondary" onClick={showAll}>Ver todo mi recorrido</Button>
   </div>
  </header>
  <p className={styles.muted}>Cada conexión parte de tu historial reconstruido. Selecciona una decisión para ver sus causas y efectos observados; los caminos futuros permanecen ocultos.</p>
  <div className={styles.legend} aria-hidden="true"><span className={styles.lSeq}/>Secuencia <span className={styles.lCarry}/>Condición entre decisiones <span className={styles.lEffect}/>Efecto diferido activado</div>
  {view.firstVisible>1&&<button type="button" className={styles.more} onClick={()=>setMonths(m=>m+MONTH_STEP)}>Cargar meses anteriores (desde el mes {Math.max(1,view.firstVisible-MONTH_STEP)})</button>}
  <div className={styles.stage}>
   <div ref={scroller} className={styles.scroller} tabIndex={0} aria-label="Lienzo del grafo; desplázate para navegar">
    <svg width={view.width*zoom} height={view.height*zoom} viewBox={`0 0 ${view.width} ${view.height}`} role="img" aria-label={`Grafo causal desde el mes ${view.firstVisible} hasta el mes ${lastMonth}`}>
     {graph.months.filter(m=>m.month>=view.firstVisible).map(m=>{const x=PAD+(m.stages[0]-view.minStage)*COL-12;return <g key={m.month}>
      <rect x={x} y={4} width={m.stages.length*COL} height={view.height-8} rx={14} className={m.month%2?styles.bandA:styles.bandB}/>
      <text x={x+10} y={18} className={styles.bandLabel}>Mes {m.month}</text></g>;})}
     {view.edges.map(e=>{const a=view.pos.get(e.from)!,b=view.pos.get(e.to)!;const hot=related.has(e.from)&&related.has(e.to)&&e.kind==='carry';
      const d=`M${a.x+W} ${a.y+H/2} C ${a.x+W+60} ${a.y+H/2}, ${b.x-60} ${b.y+H/2}, ${b.x} ${b.y+H/2}`;
      return <path key={e.kind+e.from+e.to} d={e.kind==='sequence'?`M${a.x+W/2} ${a.y+H} L${b.x+W/2} ${b.y}`:d} className={e.kind==='carry'?(e.basis==='observed-effect'?styles.delayed:hot?styles.carryHot:styles.carry):styles.seq}/>;})}
     {view.nodes.map(n=>{const p=view.pos.get(n.id)!;const dim=!!selected&&selected!==n.id&&!related.has(n.id);
      return <g key={n.id} transform={`translate(${p.x} ${p.y})`} className={[styles.node,styles['k_'+n.kind],selected===n.id?styles.sel:'',dim?styles.dim:''].join(' ')}
        tabIndex={0} role="button" aria-pressed={selected===n.id} aria-label={`Mes ${n.month}, ${n.chapterTitle}: ${n.title}. Elegiste: ${n.choice}`}
        onClick={()=>setSelected(s=>s===n.id?null:n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(s=>s===n.id?null:n.id);}}}>
       <rect width={W} height={H} rx={10}/>
       {view.offscreen.has(n.id)&&<circle cx={0} cy={H/2} r={5} className={styles.off}/>}
       <text x={10} y={21} className={styles.nTitle}>{n.title.length>24?n.title.slice(0,23)+'…':n.title}</text>
       <text x={10} y={40} className={styles.nChoice}>{n.choice.length>28?n.choice.slice(0,27)+'…':n.choice}</text>
      </g>;})}
    </svg>
   </div>
   <svg className={styles.minimap} viewBox={`0 0 ${view.width} ${view.height}`} role="img" aria-label="Minimapa: toca para desplazarte; el lienzo también permite navegación por teclado"
    onClick={e=>{const r=e.currentTarget.getBoundingClientRect();jump((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);}}>
    {view.nodes.map(n=>{const p=view.pos.get(n.id)!;return <rect key={n.id} x={p.x} y={p.y} width={W} height={H} className={related.has(n.id)||selected===n.id?styles.mHot:styles.mNode}/>;})}
   </svg>
  </div>
  {sel&&<aside className={styles.detail} aria-live="polite">
   <p className={styles.muted}>Mes {sel.month} · {sel.chapterTitle}</p>
   <h3 className={styles.title}>{sel.title}</h3>
   <p>Elegiste: <strong>{sel.choice}</strong></p>
   {causes.length>0&&<><p className={styles.muted}>Esta situación existe por:</p><ul>{causes.map(c=><li key={c.id}>Mes {c.month} · {c.title} — {c.choice}</li>)}</ul></>}
   {effects.length>0&&<><p className={styles.muted}>Esta decisión influyó en:</p><ul>{effects.map(c=><li key={c.id}>Mes {c.month} · {c.title}</li>)}</ul></>}
   {!causes.length&&!effects.length&&<p className={styles.muted}>Sin consecuencias observadas todavía.</p>}
  </aside>}
 </section></LocalizedClient>;
}

