'use client';
import {useState} from 'react';
import Link from 'next/link';
import {destinationMobility,personalMobility} from '../../lib/orbit-analytics-view';
import type {JobProfile} from '../../lib/competency-matrix';
import styles from './orbit-surface.module.css';

type Destination={key:string;title:string;expected:JobProfile['expected']};
type Cells=Parameters<typeof personalMobility>[0];

/** An exploratory, local-only view of an already-authorized personal snapshot.
 * No persisted target, access-policy change, role assignment or new data query. */
export default function OrbitMobility({data,cells,destinations}:{
 data:ReturnType<typeof personalMobility>;cells:Cells;destinations:readonly Destination[]
}){
 const [destinationKey,setDestinationKey]=useState('');
 const destination=destinations.find(item=>item.key===destinationKey)??null;
 const shown=destination?destinationMobility(cells,destination.expected,data!==null):data;
 const heading=destination?destination.title:'Mi puesto asignado';

 return <section className={styles.panel}>
  <p className={styles.eyebrow}>MOVILIDAD PROFESIONAL · EVIDENCIA PERSONAL</p>
  <h2>Objetivos y brechas observadas</h2>
  <p className={styles.muted}>Consulta tus objetivos actuales o explora los de otro puesto como referencia editorial. Esta comparación orienta prácticas de aprendizaje: no mide empleabilidad, no asigna un puesto y no certifica competencias.</p>
  <div className={styles.filters}>
   <label htmlFor="orbit-mobility-destination">Puesto de referencia
    <select id="orbit-mobility-destination" value={destinationKey} onChange={event=>setDestinationKey(event.target.value)}>
     <option value="">Mi puesto asignado</option>
     {destinations.map(item=><option key={item.key} value={item.key}>{item.title}</option>)}
    </select>
   </label>
  </div>
  {destination&&<p className={styles.notice}>Perfil editorial de referencia: {heading}. Sus niveles objetivo no reemplazan los objetivos configurados por tu empresa y no cambian tu puesto.</p>}
  {shown===null?<p role="status">Sin datos disponibles para comparar objetivos y evidencia.</p>:!shown.targets.length?<p role="status">Sin objetivos disponibles para esta selección y los filtros actuales.</p>:<>
   <p role="status" aria-live="polite">Comparación: {heading}. {shown.met} de {shown.targets.length} objetivos observados alcanzados · {shown.gaps} brechas observadas · {shown.unknown} sin evidencia suficiente.</p>
   <p className={styles.muted}>Solo se comparan las competencias incluidas en el filtro personal actual. La evidencia insuficiente nunca cuenta como brecha ni como nivel cero.</p>
   <div className={styles.mobilityTableScroll} tabIndex={0} role="region" aria-label={'Brechas personales para '+heading+': tabla'}>
    <table>
     <caption>Competencias y objetivos · {heading}</caption>
     <thead><tr><th scope="col">Competencia</th><th scope="col">Nivel observado</th><th scope="col">Objetivo</th><th scope="col">Brecha</th></tr></thead>
     <tbody>{shown.targets.map(c=><tr key={c.key}><th scope="row">{c.name}</th><td>{c.level===null?'Sin evidencia suficiente':c.level+'/4'}</td><td>{c.expected}/4</td><td>{c.gap===null?'No evaluable':c.gap===0?'Objetivo alcanzado':c.gap+' niveles por desarrollar'}</td></tr>)}</tbody>
    </table>
   </div>
   <ul className={styles.mobilityCards} aria-label={'Brechas personales para '+heading+': tarjetas'}>
    {shown.targets.map(c=><li key={c.key} className={styles.mobilityCard}>
     <h3>{c.name}</h3>
     <dl>
      <div><dt>Nivel observado</dt><dd>{c.level===null?'Sin evidencia suficiente':c.level+'/4'}</dd></div>
      <div><dt>Objetivo</dt><dd>{c.expected}/4</dd></div>
      <div><dt>Brecha</dt><dd>{c.gap===null?'No evaluable':c.gap===0?'Objetivo alcanzado':c.gap+' niveles por desarrollar'}</dd></div>
     </dl>
    </li>)}
   </ul>
  </>}
  <p className={styles.muted}>La comparación exploratoria permanece solo en esta pantalla; el informe personal exportado conserva los objetivos del perfil asignado.</p>
  <div className={styles.actions}>
   <Link prefetch={false} className={styles.button} href="/role-training/career-map">Explorar rutas profesionales →</Link>
   <Link prefetch={false} className={styles.button} href="/competencies">Revisar evidencia y refuerzos →</Link>
  </div>
 </section>;
}
