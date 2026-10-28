'use client';
import {useId,useState} from 'react';
import {useLanguage} from './localization/provider';
import type {OrbitBusinessView} from '../../lib/orbit-bi-view';
import OrbitChart from './orbit-chart';
import styles from './orbit-surface.module.css';

/** Minimal authorized BI DTO only; no raw events or cohort drilldown. */
export default function OrbitBusinessTrends({data}:{data:OrbitBusinessView}){
 const {t}=useLanguage();
 const id=useId(),[metric,setMetric]=useState('activity_events');
 const selected=data.measures.find(m=>m.key===metric)??data.measures[0];
 const points=data.trend.map(point=>({label:point.day,value:point.values[selected.key]??null}));
 const max=Math.max(1,...points.map(point=>point.value??0));
 return <div className={styles.surface}>
  <div className={styles.filters}><label htmlFor={id}>{t('Indicador de la tendencia')}
   <select id={id} value={selected.key} onChange={event=>setMetric(event.target.value)}>
    {data.measures.map(measure=><option key={measure.key} value={measure.key}>{t(measure.label)}</option>)}
   </select>
  </label></div>
  <OrbitChart title={t('Evolución diaria')+' · '+t(selected.label)} unit={t(selected.unit)} max={max} points={points}/>
  <p className={styles.notice}>
   {selected.kind==='flow'
    ?t('Cada punto representa los eventos observados de ese día; los días sin observación quedan vacíos.')
    :t('Cada punto es una fotografía diaria; no se suman personas entre días ni se interpreta la serie como usuarios únicos del periodo.')}
   {' '}{t('La actividad no equivale a aprendizaje validado, finalización ni crecimiento de competencias.')}
  </p>
 </div>;
}
