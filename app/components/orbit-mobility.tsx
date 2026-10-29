'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useLanguage} from './localization/provider';
import {destinationMobility,personalMobility} from '../../lib/orbit-analytics-view';
import type {JobProfile} from '../../lib/competency-matrix';
import styles from './orbit-surface.module.css';

type Destination={key:string;title:string;expected:JobProfile['expected']};
type Cells=Parameters<typeof personalMobility>[0];

/** Local-only comparison of the current user's authorized personal evidence.
 * Editorial targets never become assignments, certificates, or exported goals. */
export default function OrbitMobility({data,cells,destinations}:{
 data:ReturnType<typeof personalMobility>;cells:Cells;destinations:readonly Destination[]
}){
 const {t}=useLanguage();
 const [destinationKey,setDestinationKey]=useState('');
 const destination=destinations.find(item=>item.key===destinationKey)??null;
 const shown=destination?destinationMobility(cells,destination.expected,data!==null):data;
 const heading=destination?destination.title:t('Mi puesto asignado');
 const level=(value:number|null)=>value===null?t('Sin evidencia suficiente'):value+'/4';
 const gap=(value:number|null)=>value===null?t('No evaluable'):value===0?t('Objetivo alcanzado'):value+' '+t('niveles por desarrollar');
 return <section className={styles.panel}>
  <p className={styles.eyebrow}>{t('MOVILIDAD PROFESIONAL · EVIDENCIA PERSONAL')}</p>
  <h2>{t('Objetivos y brechas observadas')}</h2>
  <p className={styles.muted}>{t('Consulta tus objetivos actuales o explora los de otro puesto como referencia editorial. Esta comparación orienta prácticas de aprendizaje: no mide empleabilidad, no asigna un puesto y no certifica competencias.')}</p>
  <div className={styles.filters}>
   <label htmlFor="orbit-mobility-destination">{t('Puesto de referencia')}
    <select id="orbit-mobility-destination" value={destinationKey} onChange={event=>setDestinationKey(event.target.value)}>
     <option value="">{t('Mi puesto asignado')}</option>
     {destinations.map(item=><option key={item.key} value={item.key}>{item.title}</option>)}
    </select>
   </label>
  </div>
  {destination&&<p className={styles.notice}>{t('Perfil editorial de referencia')}: {heading}. {t('Sus niveles objetivo no reemplazan los objetivos configurados por tu empresa y no cambian tu puesto.')}</p>}
  {shown===null?<p role="status">{t('Sin datos disponibles para comparar objetivos y evidencia.')}</p>:!shown.targets.length?<p role="status">{t('Sin objetivos disponibles para esta selección y los filtros actuales.')}</p>:<>
   <p role="status" aria-live="polite">{t('Comparación')}: {heading}. {shown.met} {t('de')} {shown.targets.length} {t('objetivos observados alcanzados')} · {shown.gaps} {t('brechas observadas')} · {shown.unknown} {t('sin evidencia suficiente')}.</p>
   <p className={styles.muted}>{t('Solo se comparan las competencias incluidas en el filtro personal actual. La evidencia insuficiente nunca cuenta como brecha ni como nivel cero.')}</p>
   <div className={styles.mobilityTableScroll} tabIndex={0} role="region" aria-label={t('Brechas personales para')+' '+heading+': '+t('tabla')}>
    <table>
     <caption>{t('Competencias y objetivos')} · {heading}</caption>
     <thead><tr><th scope="col">{t('Competencia')}</th><th scope="col">{t('Nivel observado')}</th><th scope="col">{t('Objetivo')}</th><th scope="col">{t('Brecha')}</th></tr></thead>
     <tbody>{shown.targets.map(c=><tr key={c.key}><th scope="row">{c.name}</th><td>{level(c.level)}</td><td>{c.expected}/4</td><td>{gap(c.gap)}</td></tr>)}</tbody>
    </table>
   </div>
   <ul className={styles.mobilityCards} aria-label={t('Brechas personales para')+' '+heading+': '+t('tarjetas')}>
    {shown.targets.map(c=><li key={c.key} className={styles.mobilityCard}>
     <h3>{c.name}</h3>
     <dl>
      <div><dt>{t('Nivel observado')}</dt><dd>{level(c.level)}</dd></div>
      <div><dt>{t('Objetivo')}</dt><dd>{c.expected}/4</dd></div>
      <div><dt>{t('Brecha')}</dt><dd>{gap(c.gap)}</dd></div>
     </dl>
    </li>)}
   </ul>
  </>}
  <p className={styles.muted}>{t('La comparación exploratoria permanece solo en esta pantalla; el informe personal exportado conserva los objetivos del perfil asignado.')}</p>
  <div className={styles.actions}>
   <Link prefetch={false} className={styles.button} href="/role-training/career-map">{t('Explorar rutas profesionales')} →</Link>
   <Link prefetch={false} className={styles.button} href="/competencies">{t('Revisar evidencia y refuerzos')} →</Link>
  </div>
 </section>;
}
