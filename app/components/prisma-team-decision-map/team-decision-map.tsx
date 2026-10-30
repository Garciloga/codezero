'use client';

import {useMemo,useState,type KeyboardEvent} from 'react';
import type {TeamDecisionMapSnapshot} from '../../../lib/detroid/team-decision-map';
import styles from './team-decision-map.module.css';

const GAP=230,LEFT=95,WIDTH=155,HEIGHT=55,CANVAS_HEIGHT=390;
const position=(index:number)=>({x:LEFT+index*GAP,y:181+(index%2)*35});
const monthLabel=(month:string)=>new Intl.DateTimeFormat('es-MX',{month:'short',year:'numeric',timeZone:'UTC'})
  .format(new Date(month+'-15T12:00:00.000Z'));

export default function TeamDecisionMap({snapshot}: {snapshot:TeamDecisionMapSnapshot}){
  const [index,setIndex]=useState(0);
  const [showAlternatives,setShowAlternatives]=useState(true);
  const [zoom,setZoom]=useState(1);
  const real=snapshot.realNodes;
  const current=Math.min(Math.max(index,0),Math.max(0,real.length-1));
  const selected=real[current];
  const positions=useMemo(()=>new Map(real.map((node,i)=>[node.id,position(i)])),[real]);
  const alternatives=useMemo(()=>{
    const counts=new Map<string,number>();
    return snapshot.silhouettes.map(item=>{
      const slot=counts.get(item.from)??0;
      counts.set(item.from,slot+1);
      const origin=positions.get(item.from)!;
      return {...item,x:origin.x+83,y:slot%2===0?75:322+(Math.floor(slot/2)*35)};
    });
  },[snapshot.silhouettes,positions]);
  const totalWidth=Math.max(850,LEFT*2+real.length*GAP);
  const effects=snapshot.realEdges.filter(edge=>edge.kind==='observed_cause').length;

  function selectKeyboard(event:KeyboardEvent<SVGGElement>,next:number){
    if(event.key==='Enter'||event.key===' '){event.preventDefault();setIndex(next);}
  }
  if(real.length===0)return <section className={styles.empty}>Todavía no hay decisiones autorizadas.</section>;

  return <section className={styles.root} aria-label="Mapa de decisiones del equipo">
    <header className={styles.head}>
      <div>
        <p className={styles.eyebrow}>GARCILOGA · PRISMA</p>
        <h2>Mapa de decisiones del equipo</h2>
        <p>El recorrido real está resaltado. Las alternativas solo muestran su existencia.</p>
      </div>
      {snapshot.source==='synthetic_preview_v1'&&<span className={styles.preview}>EJEMPLO · DATOS FICTICIOS</span>}
    </header>
    <div className={styles.stats} aria-label="Resumen del recorrido">
      <div><strong>{snapshot.months.length}</strong><span>meses representados</span></div>
      <div><strong>{snapshot.decisions}</strong><span>decisiones tomadas</span></div>
      <div><strong>{snapshot.silhouettes.length}</strong><span>alternativas sin contenido</span></div>
      <div><strong>{effects}</strong><span>relaciones causales observadas</span></div>
    </div>
    <div className={styles.columns}>
      <div className={styles.canvasCard}>
        <div className={styles.tools}>
          <label className={styles.toggle}><input type="checkbox" checked={showAlternatives} onChange={e=>setShowAlternatives(e.target.checked)}/> Mostrar posibilidades ocultas</label>
          <div className={styles.zoom} role="group" aria-label="Zoom del árbol">
            <button type="button" onClick={()=>setZoom(z=>Math.max(.65,Math.round((z-.15)*100)/100))} aria-label="Alejar">−</button>
            <output>{Math.round(zoom*100)} %</output>
            <button type="button" onClick={()=>setZoom(z=>Math.min(1.5,Math.round((z+.15)*100)/100))} aria-label="Acercar">+</button>
            <button type="button" onClick={()=>setZoom(1)}>100 %</button>
          </div>
        </div>
        <div className={styles.scroller} tabIndex={0} aria-label="Desplazar para recorrer todos los meses">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${totalWidth} ${CANVAS_HEIGHT}`}
            width={totalWidth*zoom} height={CANVAS_HEIGHT*zoom} role="group"
            aria-label="Grafo de las decisiones tomadas y las posibilidades ocultas">
            {real.map((node,i)=>{
              const p=position(i);
              return <g key={'month-'+node.id}>
                <line x1={p.x} y1={48} x2={p.x} y2={360} className={styles.monthLine}/>
                <text x={p.x} y={24} textAnchor="middle" className={styles.monthLabel}>{monthLabel(node.month)}</text>
              </g>;
            })}
            {snapshot.realEdges.filter(edge=>edge.kind==='observed_cause').map((edge,i)=>{
              const from=positions.get(edge.from),to=positions.get(edge.to);
              if(!from||!to)return null;
              return <path key={'cause'+i} d={`M ${from.x} ${from.y-HEIGHT/2} Q ${(from.x+to.x)/2} 43 ${to.x} ${to.y-HEIGHT/2}`} className={styles.causalEdge}/>;
            })}
            {snapshot.realEdges.filter(edge=>edge.kind==='chosen').map((edge,i)=>{
              const from=positions.get(edge.from),to=positions.get(edge.to);
              if(!from||!to)return null;
              return <path key={'real'+i} d={`M ${from.x+WIDTH/2} ${from.y} C ${from.x+128} ${from.y}, ${to.x-128} ${to.y}, ${to.x-WIDTH/2} ${to.y}`} className={styles.realEdge}/>;
            })}
            {showAlternatives&&alternatives.map(item=>{
              const from=positions.get(item.from)!;
              return <g key={item.id} aria-hidden="true">
                <path d={`M ${from.x+12} ${from.y+(item.y<from.y?-HEIGHT/2:HEIGHT/2)} Q ${item.x-25} ${item.y} ${item.x} ${item.y}`} className={styles.hiddenEdge}/>
                <rect x={item.x-22} y={item.y-19} width={44} height={38} rx={9} className={styles.hiddenNode}/>
                <text x={item.x} y={item.y+6} textAnchor="middle" className={styles.hiddenMark}>?</text>
              </g>;
            })}
            {real.map((node,i)=>{
              const p=position(i);
              return <g key={node.id} role="button" tabIndex={0} aria-pressed={current===i}
                aria-label={`Decisión ${node.sequence}, ${node.title}. ${node.choice}`}
                onClick={()=>setIndex(i)} onKeyDown={event=>selectKeyboard(event,i)}
                className={current===i?styles.activeNode:styles.realNode}>
                <rect x={p.x-WIDTH/2} y={p.y-HEIGHT/2} width={WIDTH} height={HEIGHT} rx={13}/>
                <text x={p.x} y={p.y-6} textAnchor="middle" className={styles.nodeHeading}>Decisión {node.sequence}</text>
                <text x={p.x} y={p.y+13} textAnchor="middle" className={styles.nodeTitle}>{node.title.length>21?node.title.slice(0,20)+'…':node.title}</text>
              </g>;
            })}
          </svg>
        </div>
        <div className={styles.legend}>
          <span><i className={styles.greenDot}/> Decisión tomada</span>
          <span><i className={styles.grayDot}/> Alternativa anónima</span>
          <span><i className={styles.causalDot}/> Consecuencia observada</span>
        </div>
      </div>
      <aside className={styles.detail} aria-live="polite" aria-label="Detalle de la decisión seleccionada">
        <p className={styles.eyebrow}>{snapshot.memberLabel} · {monthLabel(selected.month)}</p>
        <h3>{selected.title}</h3>
        <p className={styles.sectionTitle}>Decisión efectivamente tomada</p>
        <p>{selected.choice}</p>
        <p className={styles.sectionTitle}>Consecuencias registradas</p>
        {selected.observedCauseSequences.length>0?
          <p>En esta etapa se observaron efectos de la(s) decisión(es) {selected.observedCauseSequences.join(', ')}.</p>:
          <p>No hay consecuencias diferidas observadas en esta etapa.</p>}
        <div className={styles.pager}>
          <button type="button" disabled={current===0} onClick={()=>setIndex(n=>Math.max(0,n-1))}>← Anterior</button>
          <span>{current+1} / {real.length}</span>
          <button type="button" disabled={current===real.length-1} onClick={()=>setIndex(n=>Math.min(real.length-1,n+1))}>Siguiente →</button>
        </div>
        <p className={styles.disclaimer}>Las ramas grises no revelan opciones, respuestas, métricas ni desenlaces. El recorrido es una simulación formativa, no una evaluación laboral.</p>
      </aside>
    </div>
  </section>;
}
