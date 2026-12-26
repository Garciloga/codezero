'use client';

import LocalizedClient from "../localization/client";
import {useEffect,useMemo,useRef,useState,type KeyboardEvent} from 'react';
import type {TeamDecisionMapSnapshot} from '../../../lib/detroid/team-decision-map';
import {traceRecordedInfluence,recordedInfluenceKey} from '../../../lib/enterprise-recorded-influence';
import {teamDecisionLayout,windowTeamDecisionMap,MAP_NODE_WIDTH,MAP_NODE_HEIGHT} from './team-decision-layout';
import styles from './team-decision-map.module.css';
import { Button, Checkbox } from "../../ui";

const monthLabel=(month:string)=>/^M\d{2}$/.test(month) ? 'Mes '+Number(month.slice(1)) : new Intl.DateTimeFormat('es-MX',{
  month:'short',year:'numeric',timeZone:'UTC',
}).format(new Date(month+'-15T12:00:00.000Z'));

export default function TeamDecisionMap({snapshot}:{snapshot:TeamDecisionMapSnapshot}){
  const real=snapshot.realNodes;
  const [index,setIndex]=useState(()=>Math.max(0,real.length-1));
  const [showAlternatives,setShowAlternatives]=useState(true);
  const [view,setView]=useState<'tree'|'monthly'>('tree');
  const [edgeView,setEdgeView]=useState<'todas'|'cadena'|'diferidos'>('todas');
  const [zoom,setZoom]=useState(1);
  const [monthStart,setMonthStart]=useState(()=>Math.floor(Math.max(0,snapshot.months.length-1)/6)*6);
  const scroller=useRef<HTMLDivElement>(null);
  const visible=useMemo(()=>windowTeamDecisionMap(snapshot,monthStart),[snapshot,monthStart]);
  const layout=useMemo(()=>teamDecisionLayout(visible),[visible]);
  const indexById=useMemo(()=>new Map(real.map((node,i)=>[node.id,i])),[real]);
  function selectIndex(next:number){
    const n=Math.max(0,Math.min(real.length-1,next));
    setIndex(n);
    const month=snapshot.months.indexOf(real[n].month);
    if(month>=0)setMonthStart(Math.floor(month/6)*6);
  }
  function changeMonthPage(next:number){
    const start=Math.max(0,Math.min(Math.floor(Math.max(0,snapshot.months.length-1)/6)*6,next));
    const first=real.findIndex(node=>node.month===snapshot.months[start]);
    if(first>=0)selectIndex(first);
  }
  const current=Math.min(Math.max(0,index),Math.max(0,real.length-1));
  const selected=real[current];
  const effects=snapshot.realEdges.filter(edge=>edge.kind==='observed_cause').length;
  const influence=useMemo(()=>traceRecordedInfluence(snapshot,selected?.id??null),[snapshot,selected?.id]);
  const traced=new Set(influence.relatedLinks);
  const focused=new Set(influence.relatedIds);
  const byId=new Map(real.map(node=>[node.id,node]));
  const deferred=new Set(snapshot.realEdges.filter(edge=>edge.kind==='observed_cause'&&
    byId.has(edge.from)&&byId.has(edge.to)&&byId.get(edge.from)!.month!==byId.get(edge.to)!.month)
    .map(edge=>recordedInfluenceKey(edge.from,edge.to)));
  const deferredNodes=new Set(snapshot.realEdges.filter(edge=>deferred.has(recordedInfluenceKey(edge.from,edge.to)))
    .flatMap(edge=>[edge.from,edge.to]));
  const showCausal=(from:string,to:string)=>edgeView==='todas'||
    (edgeView==='cadena'&&traced.has(recordedInfluenceKey(from,to)))||
    (edgeView==='diferidos'&&deferred.has(recordedInfluenceKey(from,to)));
  const seeDecision=(id:string)=>{const next=indexById.get(id);if(next!==undefined)selectIndex(next);};

  useEffect(()=>{
    const p=selected&&layout.positions.get(selected.id),surface=scroller.current;
    if(!p||!surface||view!=='tree')return;
    surface.scrollTo({
      left:Math.max(0,p.x*zoom-surface.clientWidth/2),
      top:Math.max(0,p.y*zoom-surface.clientHeight/2),
      behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',
    });
  },[current,zoom,view,layout,selected]);

  function selectKeyboard(event:KeyboardEvent<SVGGElement>,next:number){
    if(event.key==='Enter'||event.key===' '){event.preventDefault();selectIndex(next);}
  }
  if(!real.length)return <LocalizedClient><section className={styles.empty}>Todavía no hay decisiones autorizadas.</section></LocalizedClient>;

  const monthCards=snapshot.months.map((month,i)=>{
    const choices=snapshot.realNodes.filter(node=>node.month===month);
    const firstIndex=real.findIndex(node=>node.month===month);
    const causal=snapshot.realEdges.filter(edge=>edge.kind==='observed_cause' &&
      choices.some(node=>node.id===edge.to)).length;
    return <button className={styles.monthCard} type="button" key={month}
      disabled={firstIndex<0}
      onClick={()=>{selectIndex(firstIndex);setView('tree');}}>
      <span>{month.startsWith('M')?monthLabel(month):'Mes '+(i+1)+' · '+monthLabel(month)}</span>
      <strong>{choices.length} decisiones tomadas</strong>
      <small>{causal} conexiones causales observadas</small>
      <span className={styles.monthCardAction}>Ver recorrido →</span>
    </button>;
  });

  return <LocalizedClient><section className={styles.root} aria-label="Mapa de decisiones del equipo">
    <header className={styles.head}>
      <div>
        <p className={styles.eyebrow}>GARCILOGA · PRISMA</p>
        <h2>Mapa de decisiones del equipo</h2>
        <p>El recorrido real está resaltado. Las alternativas muestran solamente su existencia.</p>
      </div>
      {snapshot.source==='synthetic_preview_v1'&&
        <span className={styles.preview}>EJEMPLO · DATOS FICTICIOS</span>}
    </header>
    {snapshot.source==='authorized_corporate_map_v1'&&
      <p className={styles.corporateNote}>Actividad corporativa compartida: se muestran únicamente las decisiones aportadas por esta persona; los enlaces entre aportaciones son cronológicos, no transiciones directas.</p>}
    <div className={styles.stats} aria-label="Resumen del recorrido">
      <div><strong>{snapshot.months.length}</strong><span>meses representados</span></div>
      <div><strong>{snapshot.decisions}</strong><span>decisiones tomadas</span></div>
      <div><strong>{snapshot.silhouettes.length}</strong><span>alternativas anónimas</span></div>
      <div><strong>{effects}</strong><span>enlaces de efectos registrados en PRISMA</span></div>
    </div>
    <div className={styles.viewTabs} role="group" aria-label="Presentación de la analítica">
      <Button variant="secondary" aria-pressed={view==='tree'} onClick={()=>setView('tree')}>Árbol de decisiones</Button>
      <Button variant="secondary" aria-pressed={view==='monthly'} onClick={()=>setView('monthly')}>Resumen por mes</Button>
    </div>
    {view==='monthly'?<div className={styles.monthGrid}>{monthCards}</div>:
      <div className={styles.columns}>
        <div className={styles.canvasCard}>
          <div className={styles.pageHeader} role="group" aria-label="Páginas del recorrido completo">
            <Button variant="secondary" onClick={()=>changeMonthPage(monthStart-6)} disabled={monthStart===0}>← Meses anteriores</Button>
            <output>Meses {monthStart+1}–{Math.min(snapshot.months.length,monthStart+6)} de {snapshot.months.length}</output>
            <Button variant="secondary" onClick={()=>changeMonthPage(monthStart+6)} disabled={monthStart+6>=snapshot.months.length}>Meses siguientes →</Button>
          </div>
          <div className={styles.tools}>
            <div className={styles.edgeModes} role="group" aria-label="Filtrar vínculos registrados">
              <Button variant="secondary" aria-pressed={edgeView==='todas'} onClick={()=>setEdgeView('todas')}>Todas las conexiones</Button>
              <Button variant="secondary" aria-pressed={edgeView==='cadena'} onClick={()=>setEdgeView('cadena')}>Cadena del paso</Button>
              <Button variant="secondary" aria-pressed={edgeView==='diferidos'} onClick={()=>setEdgeView('diferidos')}>Efectos entre meses ({deferred.size})</Button>
            </div>
            <Checkbox className={styles.toggle} isSelected={showAlternatives} onChange={event=>setShowAlternatives(event)}>Mostrar posibilidades ocultas</Checkbox>
            <div className={styles.zoom} role="group" aria-label="Zoom del árbol">
              <Button variant="secondary" onClick={()=>setZoom(z=>Math.max(.6,Math.round((z-.15)*100)/100))} aria-label="Alejar">−</Button>
              <output>{Math.round(zoom*100)} %</output>
              <Button variant="secondary" onClick={()=>setZoom(z=>Math.min(1.5,Math.round((z+.15)*100)/100))} aria-label="Acercar">+</Button>
              <Button variant="secondary" onClick={()=>setZoom(1)}>100 %</Button>
            </div>
          </div>
          <div ref={scroller} className={styles.scroller} tabIndex={0}
            aria-label="Lienzo desplazable de los meses registrados; selecciona un nodo verde para ver el detalle">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${layout.width} ${layout.height}`}
              width={layout.width*zoom} height={layout.height*zoom} role="group"
              aria-label="Recorrido registrado y siluetas anónimas de alternativas">
              {layout.columns.map((column,i)=><g key={'month'+column.month} aria-hidden="true">
                <rect x={column.x-102} y={49} width={204} height={layout.height-82} rx="15"
                  className={i%2===0?styles.monthBand:styles.monthBandAlt}/>
                <text x={column.x} y={27} textAnchor="middle" className={styles.monthLabel}>
                  {column.month.startsWith('M')?monthLabel(column.month):'Mes '+(monthStart+i+1)+' · '+monthLabel(column.month)}
                </text>
              </g>)}
              {visible.realEdges.filter(edge=>edge.kind==='observed_cause'&&showCausal(edge.from,edge.to)).map((edge,i)=>{
                const from=layout.positions.get(edge.from),to=layout.positions.get(edge.to);
                if(!from||!to)return null;
                const arcY=Math.max(53,Math.min(from.y,to.y)-66);
                return <path key={'cause'+i}
                  d={`M ${from.x} ${from.y-MAP_NODE_HEIGHT/2} C ${from.x} ${arcY}, ${to.x} ${arcY}, ${to.x} ${to.y-MAP_NODE_HEIGHT/2}`}
                  className={styles.causalEdge}/>;
              })}
              {visible.realEdges.filter(edge=>edgeView==='todas'&&(edge.kind==='chosen'||edge.kind==='chronological')).map((edge,i)=>{
                const from=layout.positions.get(edge.from),to=layout.positions.get(edge.to);
                if(!from||!to)return null;
                const same=from.x===to.x;
                const d=same?
                  `M ${from.x} ${from.y+MAP_NODE_HEIGHT/2} L ${to.x} ${to.y-MAP_NODE_HEIGHT/2}`:
                  `M ${from.x+MAP_NODE_WIDTH/2} ${from.y} C ${from.x+155} ${from.y}, ${to.x-155} ${to.y}, ${to.x-MAP_NODE_WIDTH/2} ${to.y}`;
                return <path key={'path'+i} d={d} className={edge.kind==='chronological'?styles.chronologicalEdge:styles.realEdge}/>;
              })}
              {showAlternatives&&edgeView==='todas'&&layout.silhouettes.map(item=>{
                const from=layout.positions.get(item.from)!;
                return <g key={item.id} aria-hidden="true">
                  <path d={`M ${from.x+MAP_NODE_WIDTH/2-3} ${from.y} Q ${item.x-14} ${item.y} ${item.x} ${item.y}`}
                    className={styles.hiddenEdge}/>
                  <rect x={item.x-16} y={item.y-13} width={32} height={26}
                    rx={7} className={styles.hiddenNode}/>
                  <text x={item.x} y={item.y+5} textAnchor="middle" className={styles.hiddenMark}>?</text>
                </g>;
              })}
              {visible.realNodes.map(node=>{
                const i=indexById.get(node.id)!;
                const point=layout.positions.get(node.id)!;
                return <g key={node.id} tabIndex={0} role="button"
                  aria-pressed={current===i}
                  aria-label={`Decisión ${node.sequence}, ${node.title}. ${node.choice}`}
                  onClick={()=>selectIndex(i)} onKeyDown={event=>selectKeyboard(event,i)}
                  className={current===i?styles.activeNode:styles.realNode+(edgeView!=='todas'&&!(edgeView==='cadena'?focused:deferredNodes).has(node.id)?' '+styles.dimNode:'')}>
                  <rect x={point.x-MAP_NODE_WIDTH/2} y={point.y-MAP_NODE_HEIGHT/2}
                    width={MAP_NODE_WIDTH} height={MAP_NODE_HEIGHT} rx={13}/>
                  <text x={point.x} y={point.y-7} textAnchor="middle"
                    className={styles.nodeHeading}>Decisión {node.sequence}</text>
                  <text x={point.x} y={point.y+13} textAnchor="middle"
                    className={styles.nodeTitle}>{node.title.length>22?node.title.slice(0,21)+'…':node.title}</text>
                </g>;
              })}
            </svg>
          </div>
          <div className={styles.legend}>
            <span><i className={styles.greenDot}/> Decisión tomada</span>
            <span><i className={styles.grayDot}/> Alternativa sin información</span>
            <span><i className={styles.causalDot}/> Relación causal observada</span>
            {snapshot.source==='authorized_corporate_map_v1'&&<span><i className={styles.causalDot}/> Enlaces cronológicos entre aportaciones</span>}
          </div>
          <nav className={styles.miniMonths} aria-label="Saltar directamente a un mes">
            {snapshot.months.map((month,i)=>{
              const first=real.findIndex(node=>node.month===month);
              const total=real.filter(node=>node.month===month).length;
              return <Button variant="secondary" key={month} aria-label={`Ir al mes ${i+1}, ${total} decisiones`} aria-current={selected.month===month?'step':undefined} disabled={first<0} onClick={()=>selectIndex(first)}>
                <span>{i+1}</span><small>{total}</small>
              </Button>;
            })}
          </nav>
        </div>
        <aside className={styles.detail} aria-live="polite" aria-label="Detalle de la decisión seleccionada">
          <p className={styles.eyebrow}>{snapshot.memberLabel} · {monthLabel(selected.month)}</p>
          <h3>{selected.title}</h3>
          <p className={styles.sectionTitle}>Decisión efectivamente tomada</p>
          <p>{selected.choice}</p>
          <p className={styles.sectionTitle}>Consecuencias registradas</p>
          {selected.observedCauseSequences.length>0?
            <p>El recorrido registra vínculos de los pasos {selected.observedCauseSequences.join(', ')} con esta decisión.</p>:
            <p>No constan efectos diferidos asociados a este paso en el registro compartido.</p>}
          <div className={styles.influence} aria-label="Rastreo de vínculos registrados">
            <strong>Rastreo de este paso</strong>
            <p>{influence.earlier.length} antecedente(s) conectados · {influence.later.length} paso(s) posteriores vinculados · {influence.crossMonthLinks} enlace(s) entre meses.</p>
            <p className={styles.sectionTitle}>Decisiones anteriores vinculadas directamente</p>
            {influence.directBefore.length?<div className={styles.traceLinks}>{influence.directBefore.map(node=>
              <Button variant="secondary" key={node.id} onClick={()=>seeDecision(node.id)}>
                <span>Paso {node.sequence} · {monthLabel(node.month)}</span><strong>{node.title}</strong>
              </Button>)}</div>:<p className="gds-empty-inline">Sin vínculos anteriores registrados.</p>}
            <p className={styles.sectionTitle}>Pasos posteriores vinculados directamente</p>
            {influence.directAfter.length?<div className={styles.traceLinks}>{influence.directAfter.map(node=>
              <Button variant="secondary" key={node.id} onClick={()=>seeDecision(node.id)}>
                <span>Paso {node.sequence} · {monthLabel(node.month)}</span><strong>{node.title}</strong>
              </Button>)}</div>:<p>Sin efectos posteriores registrados.</p>}
            <p className={styles.traceCaveat}>Estos vínculos corresponden a eventos ya registrados dentro de PRISMA; no predicen resultados ni demuestran efectos en el trabajo. Los saltos entre meses llevan a la decisión realmente compartida.</p>
          </div>
          <div className={styles.pager}>
            <Button variant="secondary" disabled={current===0} onClick={()=>selectIndex(current-1)}>← Anterior</Button>
            <span>{current+1} / {real.length}</span>
            <Button variant="secondary" disabled={current===real.length-1} onClick={()=>selectIndex(current+1)}>Siguiente →</Button>
          </div>
          <p className={styles.disclaimer}>Las rutas grises no revelan respuestas, condiciones, métricas ni desenlaces. El recorrido de PRISMA no equivale a una evaluación de desempeño laboral.</p>
        </aside>
      </div>}
  </section></LocalizedClient>;
}
