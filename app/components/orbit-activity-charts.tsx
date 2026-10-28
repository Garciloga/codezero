'use client';
import {useState} from 'react';
import {useLanguage} from './localization/provider';
import type {ActivityGroup,DistributionPart} from '../../lib/orbit-analytics-view';
import styles from './orbit-surface.module.css';

/** Reads only the user's already-authorized assignment snapshot.
 * An empty competency bucket is always rendered with finite percentages. */
export default function OrbitActivityCharts({parts,total,groups}:{parts:DistributionPart[];total:number;groups:ActivityGroup[]|null}){
 const {t}=useLanguage();
 const [selected,setSelected]=useState<string|null>(null);
 const selectedPart=parts.find(p=>p.key===selected);
 const max=Math.max(1,...parts.map(p=>p.value));
 const completed=parts.find(p=>p.key==='completed')?.value??0;
 const partName=(p:DistributionPart)=>t(p.label);
 const groupName=(g:ActivityGroup)=>g.key==='unclassified'?t('Sin clasificación canónica'):g.label;
 return <div className={styles.grid}>
  <section className={styles.panel}><h2>{t('Estado de mis actividades')}</h2>{total>0?<>
   <div className={styles.distribution}>
    <svg viewBox="0 0 160 160" className={styles.donut} role="img" aria-label={parts.map(p=>partName(p)+': '+p.value+' '+t('de')+' '+total).join('; ')}>
     <circle cx="80" cy="80" r="58" fill="none" stroke="var(--vivo-soft)" strokeWidth="16"/>
     <circle cx="80" cy="80" r="58" fill="none" stroke="currentColor" strokeWidth="16" pathLength="100" strokeDasharray={(completed/total*100)+' 100'} transform="rotate(-90 80 80)"/>
     <text x="80" y="78" textAnchor="middle" fill="var(--orbit-ink)" fontSize="24">{completed}/{total}</text>
     <text x="80" y="98" textAnchor="middle" fill="var(--orbit-ink)" fontSize="11">{t('completadas')}</text>
    </svg>
    <dl className={styles.chartLegend}>{parts.map(p=><div key={p.key}><dt>
      <button type="button" className={styles.button} aria-pressed={selected===p.key} onClick={()=>setSelected(v=>v===p.key?null:p.key)}>{partName(p)}</button>
     </dt><dd>{p.value} {t('de')} {total}</dd></div>)}</dl>
   </div>
   <div className={styles.barList}>{parts.map(p=><div className={styles.barRow} data-selected={selected===p.key} key={p.key}>
    <span>{partName(p)}</span><div className={styles.barTrack}><i style={{width:(p.value/max*100)+'%'}}/></div><strong>{p.value}</strong>
   </div>)}</div>
   {selectedPart&&<p className={styles.notice} role="status">{partName(selectedPart)}: {selectedPart.value} {t('de')} {total} {t('actividades asignadas en este periodo')}.</p>}
  </>:<p>{t('Sin actividades asignadas en este periodo. No hay denominador para calcular finalización.')}</p>}
  <p className={styles.muted}>{t('Distribución del estado actual de tus asignaciones; no representa participación de toda la empresa.')}</p>
  </section>
  <section className={styles.panel}><h2>{t('Asignaciones por competencia')}</h2>{groups?.length?<>
   <p className={styles.muted}>{t('Cada barra representa el total de actividades asignadas a esa competencia. Los números distinguen completadas y pendientes.')}</p>
   <div className={styles.barList}>{groups.map(group=>{
    const count=group.completed+group.pending;
    const completedPercent=count>0?group.completed/count*100:0;
    const pendingPercent=count>0?group.pending/count*100:0;
    return <div key={group.key}><strong>{groupName(group)}</strong>
     <div className={styles.stack} role="img" aria-label={groupName(group)+': '+group.completed+' '+t('completadas')+' '+t('y')+' '+group.pending+' '+t('pendientes')}>
      <span style={{width:completedPercent+'%'}}/><i style={{width:pendingPercent+'%'}}/>
     </div>
     <small>{group.completed} {t('completadas')} · {group.pending} {t('pendientes')} · {count} {t('asignadas')}</small>
    </div>;
   })}</div>
  </>:<p>{groups===null?t('No hay una distribución consistente disponible.'):t('Sin asignaciones clasificadas para estos filtros.')}</p>}
  </section>
 </div>;
}
