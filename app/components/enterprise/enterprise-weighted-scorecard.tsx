'use client';

import LocalizedClient from "../localization/client";
import {Activity,BookOpenCheck,Info,ShieldCheck,Target} from 'lucide-react';
import type {WeightedLearning,WeightedMonth} from '../../../lib/enterprise-weighted-learning';
import styles from './enterprise-weighted-scorecard.module.css';
import { Button } from "../../ui";

type Props={
  value:WeightedLearning|null|undefined;
  group:string;month:string;
  onMonthChange:(month:string)=>void;
};
const reason:Record<WeightedMonth['status'],string>={
  ready:'Índice formativo calculado',
  small_group:'Cohorte insuficiente para publicar una puntuación agregada',
  missing_profiles:'No hay cinco perfiles formativos asignados y visibles en esta cohorte',
  insufficient_evidence:'Faltan tres casos independientes revisados por competencia y cinco personas evaluables',
  insufficient_coverage:'La cobertura ponderada de competencias todavía es insuficiente',
};
export default function EnterpriseWeightedScorecard({value,group,month,onMonthChange}:Props){
  if(!value||value.status==='unavailable')return <LocalizedClient><section className={styles.panel} role="status">
    <h3>Ponderación formativa por puesto</h3>
    <p>No fue posible comprobar perfiles y evidencias con los permisos actuales. No se generan números estimados.</p>
  </section></LocalizedClient>;
  const series=value.byGroup[group||'all']??null;
  const selected=series?.find(x=>x.month===month)??null;
  const valid=series?.filter(x=>x.status==='ready')??[];
  return <LocalizedClient><section className={styles.panel} aria-label="Cálculo educativo ponderado con evidencia real">
    <header className={styles.header}><div><span className={styles.eyebrow}><Target size={14}/> SCORECARD REAL · METODOLOGÍA V1</span>
      <h3>Índice formativo ponderado por puesto</h3>
      <p>Se calcula con revisiones humanas, casos independientes y el perfil formativo asignado. Nunca es una evaluación de rendimiento, aptitud para empleo o probabilidad de promoción.</p></div>
      <span className={styles.access}><ShieldCheck size={14}/> Datos agregados · cohorte mínima de 5</span>
    </header>
    {!series?<div role="status" className={styles.empty}>No se publica una puntuación: el grupo no alcanza cinco personas autorizadas. No se inventan datos ni se revela un grupo pequeño.</div>:
      <>
        <div className={styles.indicators}>
          <article><span>Índice del mes</span><strong>{selected?.score===null||selected?.score===undefined?'—':selected.score+' / 100'}</strong>
            <small>{selected?reason[selected.status]:'Periodo no disponible'}</small></article>
          <article><span>Cobertura ponderada</span><strong>{selected?.coveragePercent===null||selected?.coveragePercent===undefined?'—':selected.coveragePercent+'%'}</strong>
            <small>Porcentaje de importancia de competencias con evidencia suficiente</small></article>
          <article><span>Personas evaluables</span><strong>{selected?.assessedPeople??'—'}</strong>
            <small>El indicador se oculta si hay menos de cinco personas válidamente evaluadas</small></article>
          <article><span>Meses con índice sustentado</span><strong>{valid.length} / 24</strong>
            <small>Sin valores interpolados para meses sin datos</small></article>
        </div>
        <div className={styles.chart} role="group" aria-label="Evolución real del índice formativo durante 24 meses">
          {series.map(point=><Button variant="secondary" key={point.month} onClick={()=>onMonthChange(point.month)} aria-pressed={point.month===month} title={point.month+': '+(point.score===null?reason[point.status]:point.score+' de 100')} aria-label={point.month+': '+(point.score===null?'sin puntuación verificable':point.score+' de 100')}>
            <span className={styles.bar}><i style={{height:point.score===null?'0%':Math.max(3,point.score)+'%'}}/></span>
            <span className={styles.month}>{point.month.slice(5)}</span>
            <span className={styles.year}>{point.month.slice(2,4)}</span>
          </Button>)}
        </div>
      </>}
    <div className={styles.method}><div><BookOpenCheck size={17}/><strong>Cómo se pondera</strong></div>
      <p>Ejercicio ×1 · entregable ×3 · proyecto ×5 · evaluación integradora ×8. Las revisiones de los últimos 90 días pesan el doble. Se utiliza la revisión humana más reciente de cada caso independiente.</p>
      <p>La importancia configurada en el perfil de puesto se traduce a baja ×1, media ×2 y alta ×3. Se necesitan al menos tres casos independientes por competencia, tres competencias evaluables, 50% de cobertura del perfil y cinco personas para publicar un agregado.</p>
      <p><Info size={13}/> Las ponderaciones son transparentes y versionadas, pero deben calibrarse con evidencia y responsables académicos antes de utilizarlas como referencia comercial. Nunca sustituyen una evaluación humana.</p>
      <span className={styles.version}><Activity size={13}/> Fuente: learning_evidence_history + learning_job_profiles · {value.version}</span>
    </div>
  </section></LocalizedClient>;
}
