'use client';
import {useId,useState} from 'react';
import type {OrbitBusinessView} from '../../lib/orbit-bi-view';
import OrbitChart from './orbit-chart';
import styles from './orbit-surface.module.css';

/** Receives the minimal authorized DTO, never BI observations or cohort breakdowns. */
export default function OrbitBusinessTrends({data}:{data:OrbitBusinessView}){
 const id=useId(),[metric,setMetric]=useState('activity_events');
 const selected=data.measures.find(m=>m.key===metric)??data.measures[0];
 const points=data.trend.map(point=>({label:point.day,value:point.values[selected.key]??null}));
 const max=Math.max(1,...points.map(point=>point.value??0));
 return <div className={styles.surface}>
  <div className={styles.filters}><label htmlFor={id}>Indicador de la tendencia<select id={id} value={selected.key} onChange={event=>setMetric(event.target.value)}>
   {data.measures.map(measure=><option key={measure.key} value={measure.key}>{measure.label}</option>)}
  </select></label></div>
  <OrbitChart title={'Evolución diaria · '+selected.label} unit={selected.unit} max={max} points={points}/>
  <p className={styles.notice}>{selected.kind==='flow'?'Cada punto representa los eventos observados de ese día; los días sin observación quedan vacíos.':'Cada punto es una fotografía diaria; no se suman personas entre días ni se interpreta la serie como usuarios únicos del periodo.'} La actividad no equivale a aprendizaje validado, finalización ni crecimiento de competencias.</p>
 </div>;
}
