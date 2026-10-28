'use client';
import {useState} from 'react';
import type {ActivityGroup,DistributionPart} from '../../lib/orbit-analytics-view';
import styles from './orbit-surface.module.css';

/** Only accepts the authorized personal snapshot, never raw peer records. */
export default function OrbitActivityCharts({parts,total,groups}:{parts:DistributionPart[];total:number;groups:ActivityGroup[]|null}){
 const [selected,setSelected]=useState<string|null>(null);
 const selectedPart=parts.find(p=>p.key===selected);
 const max=Math.max(1,...parts.map(p=>p.value));
 const completed=parts.find(p=>p.key==='completed')?.value??0;
 return <div className={styles.grid}>
  <section className={styles.panel}><h2>Estado de mis actividades</h2>{total>0?<>
   <div className={styles.distribution}><svg viewBox="0 0 160 160" className={styles.donut} role="img" aria-label={parts.map(p=>p.label+': '+p.value+' de '+total).join('; ')}>
    <circle cx="80" cy="80" r="58" fill="none" stroke="var(--vivo-soft)" strokeWidth="16"/>
    <circle cx="80" cy="80" r="58" fill="none" stroke="currentColor" strokeWidth="16" pathLength="100" strokeDasharray={(completed/total*100)+' 100'} transform="rotate(-90 80 80)"/>
    <text x="80" y="78" textAnchor="middle" fill="var(--orbit-ink)" fontSize="24">{completed}/{total}</text><text x="80" y="98" textAnchor="middle" fill="var(--orbit-ink)" fontSize="11">completadas</text>
   </svg><dl className={styles.chartLegend}>{parts.map(p=><div key={p.key}><dt><button type="button" className={styles.button} aria-pressed={selected===p.key} onClick={()=>setSelected(v=>v===p.key?null:p.key)}>{p.label}</button></dt><dd>{p.value} de {total}</dd></div>)}</dl></div>
   <div className={styles.barList}>{parts.map(p=><div className={styles.barRow} data-selected={selected===p.key} key={p.key}><span>{p.label}</span><div className={styles.barTrack}><i style={{width:(p.value/max*100)+'%'}}/></div><strong>{p.value}</strong></div>)}</div>
   {selectedPart&&<p className={styles.notice} role="status">{selectedPart.label}: {selectedPart.value} de {total} actividades asignadas en este periodo.</p>}
  </>:<p>Sin actividades asignadas en este periodo. No hay denominador para calcular finalización.</p>}
  <p className={styles.muted}>Distribución del estado actual de tus asignaciones; no representa participación de toda la empresa.</p></section>
  <section className={styles.panel}><h2>Asignaciones por competencia</h2>{groups?.length?<>
   <p className={styles.muted}>Cada barra representa el total de actividades asignadas a esa competencia. Los números distinguen completadas y pendientes.</p>
   <div className={styles.barList}>{groups.map(group=><div key={group.key}><strong>{group.label}</strong><div className={styles.stack} role="img" aria-label={group.label+': '+group.completed+' completadas y '+group.pending+' pendientes'}>
    <span style={{width:(group.completed/(group.completed+group.pending)*100)+'%'}}/><i style={{width:(group.pending/(group.completed+group.pending)*100)+'%'}}/>
   </div><small>{group.completed} completadas · {group.pending} pendientes · {group.completed+group.pending} asignadas</small></div>)}</div>
  </>:<p>{groups===null?'No hay una distribución consistente disponible.':'Sin asignaciones clasificadas para estos filtros.'}</p>}</section>
 </div>;
}
