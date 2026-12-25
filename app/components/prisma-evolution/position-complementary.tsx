'use client';
import LocalizedClient from '../localization/client';
import {useState} from 'react';
import styles from './position-chronology.module.css';
import type {ComplementaryPersonalChronology} from '../../../lib/prisma-evolution/position-content/complementary-history.ts';

type Data = ComplementaryPersonalChronology & {legacyAttemptFound:boolean};
export default function PositionComplementaryPanel({data}:{data:Data}) {
  const latest=data.months.filter(m=>m.chaptersCompleted>0).at(-1)?.month??1;
  const [month,setMonth]=useState(latest);
  const row=data.months.find(m=>m.month===month)??data.months[0];
  return <LocalizedClient><section className={styles.panel} aria-labelledby="prisma-complemento-heading">
    <div className={styles.heading}>
      <div>
        <p className={styles.kicker}>Prisma Evolution · Recorrido complementario</p>
        <h2 id="prisma-complemento-heading">Un recorrido, dos perspectivas</h2>
        <p className={styles.muted}>36 capítulos transversales existentes + 36 específicos de tu posición. Los avances previos se conservan, no se repiten ni se sustituyen.</p>
      </div>
      <div className={styles.progress} aria-label={'Progreso total del recorrido: '+data.completionPercent+' por ciento'}>
        <strong>{data.completionPercent}%</strong>
        <span>{data.chaptersCompleted} de {data.chaptersTotal} capítulos</span>
      </div>
    </div>
    <div className={styles.summary} aria-label="Avance por recorrido">
      <div><span>Fundamentos transversales</span><strong>{data.transversal.chaptersCompleted} / 36</strong></div>
      <div><span>Especialidad del puesto</span><strong>{data.specialist.chaptersCompleted} / 36</strong></div>
      <div><span>Relaciones causales observadas</span><strong>{data.causalConnections}</strong></div>
    </div>
    {!data.legacyAttemptFound&&<p className={styles.muted} role="status">
      No encontramos un intento de la temporada transversal en esta base QA. No se perdió ni se ha reiniciado ningún avance: los registros de otros entornos permanecen donde están.
    </p>}
    <div className={styles.timeline} role="group" aria-label="Navegar por los 12 meses combinados">
      {data.months.map(m=><button key={m.month} type="button"
        className={[styles.month,m.month===month?styles.active:'',m.monthCompleted?styles.done:''].join(' ')}
        aria-pressed={m.month===month} onClick={()=>setMonth(m.month)}
        aria-label={'Mes '+m.month+', '+m.chaptersCompleted+' de 6 capítulos completados'}>
        <span>Mes {m.month}</span>
        <strong>{m.chaptersCompleted}/6</strong>
      </button>)}
    </div>
    <div className={styles.detail}>
      <div>
        <h3>Mes {row.month} · Fundamentos</h3>
        <p className={styles.muted}>{row.transversalCompleted} de 3 capítulos realizados</p>
        {row.transversalChapters.length?<ol className={styles.chapterList}>
          {row.transversalChapters.map(ch=><li key={ch.key}>
            <h4>Capítulo transversal {ch.order}: {ch.title}</h4>
            <ul>{ch.decisions.map((decision,i)=><li key={i}>
              <span>{decision.title}</span><strong>{decision.choice}</strong>
            </li>)}</ul>
          </li>)}
        </ol>:<p className={styles.muted}>Sin capítulos transversales completados en este mes.</p>}
      </div>
      <div>
        <h3>Mes {row.month} · Especialidad</h3>
        <p className={styles.muted}>{row.specialistCompleted} de 3 capítulos realizados</p>
        {row.specialistChapters.length?<ol className={styles.chapterList}>
          {row.specialistChapters.map(ch=><li key={ch.key}>
            <h4>Capítulo especializado {ch.order}: {ch.title}</h4>
            <ul>{ch.decisions.map((decision,i)=><li key={i}>
              <span>{decision.title}</span><strong>{decision.choice}</strong>
            </li>)}</ul>
          </li>)}
        </ol>:<p className={styles.muted}>Sin capítulos especializados completados en este mes.</p>}
      </div>
    </div>
    <p className={styles.notice}>
      Cada historia mantiene sus consecuencias propias y auditables; las relaciones entre ambas no se inventan.
      Este porcentaje representa únicamente finalización de simulaciones, no competencias verificadas ni desempeño laboral.
    </p>
  </section></LocalizedClient>;
}
