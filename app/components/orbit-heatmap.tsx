'use client';
import {useRef,useState} from 'react';
import styles from './orbit-surface.module.css';
export type HeatmapCell={key:string;name:string;level:number|null;count:number;expected:number|null};
/** Only receives the current user's authorized projection. No raw evidence or peer records. */
export default function OrbitHeatmap({cells}:{cells:HeatmapCell[]}){
 const [selected,setSelected]=useState<HeatmapCell|null>(null);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement|null>(null);
 return <section className={styles.panel}><h2>Mi mapa de competencias</h2><p className={styles.muted}>Escala canónica de 0 a 4. La ausencia de evidencia se muestra sin nivel y no representa bajo desempeño. Esta vista no incluye métricas simuladas de Prisma.</p>
  <div className={styles.scroll} tabIndex={0} role="region" aria-label="Mapa de calor personal"><table><caption>Mi nivel con evidencia suficiente</caption><thead><tr><th scope="col">Alcance</th>{cells.map(c=><th scope="col" key={c.key}>{c.name}</th>)}</tr></thead><tbody><tr><th scope="row">Mi progreso</th>{cells.map(c=><td key={c.key}><button type="button" className={styles.heatCell} data-level={c.level??'empty'}
   onClick={event=>{trigger.current=event.currentTarget;setSelected(c);dialog.current?.showModal();}} aria-label={c.name+': '+(c.level===null?'Sin evidencia suficiente':c.level+'/4')}>{c.level===null?'Sin evidencia suficiente':c.level+'/4'}</button></td>)}</tr></tbody></table></div>
  {!cells.length&&<p>Sin competencias disponibles para estos filtros.</p>}
  <p className={styles.muted}>0 Nivel aún no alcanzado · 1 Reconoce · 2 Aplica con apoyo · 3 Aplica solo · 4 Sostiene · Sin nivel: evidencia insuficiente.</p>
  <dialog ref={dialog} className={styles.inspector} aria-labelledby="orbit-cell-title" onClose={()=>trigger.current?.focus()}><button type="button" className={styles.button} onClick={()=>dialog.current?.close()}>Cerrar detalle</button>
   <h2 id="orbit-cell-title">{selected?.name}</h2><p>Alcance: mi información personal</p><p>Nivel: {selected?.level===null?'Sin evidencia suficiente':selected?.level+'/4'}</p><p>Evidencias consideradas por el modelo canónico: {selected?.count??'—'}.</p><p>Nivel objetivo del puesto: {selected?.expected??'Sin objetivo asignado'}</p><p className={styles.muted}>El nivel requiere al menos tres evidencias según el modelo actual. No se infiere evolución sin observaciones comparables.</p><a className={styles.button} href="/competencies">Consultar evidencias y siguientes acciones →</a>
  </dialog>
 </section>;
}
