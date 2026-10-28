'use client';
import {useEffect,useRef,useState,type MouseEvent} from 'react';
import styles from './orbit-surface.module.css';

export type HeatmapCell={key:string;name:string;level:number|null;count:number;expected:number|null};

/** Only receives the current user's authorized projection. No raw evidence or peer records.
 * Selection is keyed to CURRENT props, never a snapshot retained after scope changes. */
export default function OrbitHeatmap({cells}:{cells:HeatmapCell[]}){
 const [selectedKey,setSelectedKey]=useState<string|null>(null);
 const selected=selectedKey===null?null:cells.find(c=>c.key===selectedKey)??null;
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement|null>(null);

 useEffect(()=>{
  // Closing a removed competency prevents the inspector retaining data from a previous filter.
  if(selectedKey!==null&&selected===null&&dialog.current?.open)dialog.current.close();
 },[selectedKey,selected]);

 const inspect=(cell:HeatmapCell,event:MouseEvent<HTMLButtonElement>)=>{
  trigger.current=event.currentTarget;
  setSelectedKey(cell.key);
  if(!dialog.current?.open)dialog.current?.showModal();
 };
 const level=(cell:HeatmapCell)=>cell.level===null?'Sin evidencia suficiente':cell.level+'/4';
 const expected=(cell:HeatmapCell)=>cell.expected===null?'Sin objetivo asignado':cell.expected+'/4';
 return <section className={styles.panel}>
  <h2>Mi mapa de competencias</h2>
  <p className={styles.muted}>Escala canónica de 0 a 4. La ausencia de evidencia se muestra sin nivel y no representa bajo desempeño. Esta vista no incluye métricas simuladas de Prisma.</p>
  <div className={styles.heatmapTableScroll} tabIndex={0} role="region" aria-label="Mapa de calor personal: tabla">
   <table><caption>Mi nivel con evidencia suficiente</caption><thead><tr><th scope="col">Alcance</th>{cells.map(c=><th scope="col" key={c.key}>{c.name}</th>)}</tr></thead>
    <tbody><tr><th scope="row">Mi progreso</th>{cells.map(c=><td key={c.key}><button type="button" className={styles.heatCell} data-level={c.level??'empty'}
     onClick={event=>inspect(c,event)} aria-label={c.name+': '+level(c)}>{level(c)}</button></td>)}</tr></tbody>
   </table>
  </div>
  <ul className={styles.heatmapMobile} aria-label="Mi mapa de competencias en tarjetas">
   {cells.map(c=><li key={c.key}><button type="button" className={styles.heatmapTile} data-level={c.level??'empty'}
    onClick={event=>inspect(c,event)} aria-label={c.name+': '+level(c)+'. Objetivo: '+expected(c)}>
    <span className={styles.heatmapTileName}>{c.name}</span>
    <strong>{level(c)}</strong><small>Objetivo: {expected(c)}</small>
   </button></li>)}
  </ul>
  {!cells.length&&<p>Sin competencias disponibles para estos filtros.</p>}
  <p className={styles.muted}>0 Nivel aún no alcanzado · 1 Reconoce · 2 Aplica con apoyo · 3 Aplica solo · 4 Sostiene · Sin nivel: evidencia insuficiente.</p>
  <dialog ref={dialog} className={styles.inspector} aria-labelledby="orbit-cell-title"
   onClose={()=>{if(trigger.current?.isConnected)trigger.current.focus();}}>
   <button type="button" className={styles.button} onClick={()=>dialog.current?.close()}>Cerrar detalle</button>
   <h2 id="orbit-cell-title">{selected?.name??'Competencia no disponible'}</h2>
   {selected?<><p>Alcance: mi información personal</p><p>Nivel: {level(selected)}</p>
    <p>Evidencias consideradas por el modelo canónico: {selected.count}.</p><p>Nivel objetivo del puesto: {expected(selected)}</p>
    <p className={styles.muted}>El nivel requiere al menos tres evidencias según el modelo actual. No se infiere evolución sin observaciones comparables.</p>
    <a className={styles.button} href="/competencies">Consultar evidencias y siguientes acciones →</a></>:<p role="status">La competencia ya no pertenece al filtro actual. Cierra el detalle para continuar.</p>}
  </dialog>
 </section>;
}
