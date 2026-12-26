'use client';
import {useEffect,useRef,useState,type MouseEvent} from 'react';
import {useLanguage} from './localization/provider';
import styles from './orbit-surface.module.css';

export type HeatmapCell={key:string;name:string;level:number|null;count:number;expected:number|null};

/** The current user's authorized projection only. Selection never retains
 * an older DTO when evidence filters or the account scope change. */
export default function OrbitHeatmap({cells}:{cells:HeatmapCell[]}){
 const {t}=useLanguage();
 const [selectedKey,setSelectedKey]=useState<string|null>(null);
 const selected=selectedKey===null?null:cells.find(c=>c.key===selectedKey)??null;
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement|null>(null);

 useEffect(()=>{
  if(selectedKey!==null&&selected===null&&dialog.current?.open)dialog.current.close();
 },[selectedKey,selected]);

 const inspect=(cell:HeatmapCell,event:MouseEvent<HTMLButtonElement>)=>{
  trigger.current=event.currentTarget;
  setSelectedKey(cell.key);
  if(!dialog.current?.open)dialog.current?.showModal();
 };
 const level=(cell:HeatmapCell)=>cell.level===null?t('Sin evidencia suficiente'):cell.level+'/4';
 const expected=(cell:HeatmapCell)=>cell.expected===null?t('Sin objetivo asignado'):cell.expected+'/4';

 return <section className={styles.panel}>
  <h2>{t('Mi mapa de competencias')}</h2>
  <p className={styles.muted}>{t('Escala canónica de 0 a 4. La ausencia de evidencia se muestra sin nivel y no representa bajo desempeño. Esta vista no incluye métricas simuladas de Prisma.')}</p>
  <div className={styles.heatmapTableScroll} tabIndex={0} role="region" aria-label={t('Mapa de calor personal: tabla')}>
   <table><caption>{t('Mi nivel con evidencia suficiente')}</caption><thead><tr><th scope="col">{t('Alcance')}</th>{cells.map(c=><th scope="col" key={c.key}>{c.name}</th>)}</tr></thead>
    <tbody><tr><th scope="row">{t('Mi progreso')}</th>{cells.map(c=><td key={c.key}><button type="button" className={styles.heatCell} data-level={c.level??'empty'}
     onClick={event=>inspect(c,event)} aria-label={c.name+': '+level(c)}>{level(c)}</button></td>)}</tr></tbody>
   </table>
  </div>
  <ul className={styles.heatmapMobile} aria-label={t('Mi mapa de competencias en tarjetas')}>
   {cells.map(c=><li key={c.key}><button type="button" className={styles.heatmapTile} data-level={c.level??'empty'}
    onClick={event=>inspect(c,event)} aria-label={c.name+': '+level(c)+'. '+t('Objetivo')+': '+expected(c)}>
    <span className={styles.heatmapTileName}>{c.name}</span>
    <strong>{level(c)}</strong><small>{t('Objetivo')}: {expected(c)}</small>
   </button></li>)}
  </ul>
  {!cells.length&&<p>{t('Sin competencias disponibles para estos filtros.')}</p>}
  <p className={styles.muted}>{t('0 Nivel aún no alcanzado · 1 Reconoce · 2 Aplica con apoyo · 3 Aplica solo · 4 Sostiene · Sin nivel: evidencia insuficiente.')}</p>
  <dialog ref={dialog} className={styles.inspector} aria-labelledby="orbit-cell-title"
   onClose={()=>{if(trigger.current?.isConnected)trigger.current.focus();}}>
   <button type="button" className={styles.button} onClick={()=>dialog.current?.close()}>{t('Cerrar detalle')}</button>
   <h2 id="orbit-cell-title">{selected?.name??t('Competencia no disponible')}</h2>
   {selected?<><p>{t('Alcance')}: {t('Mi información personal')}</p>
    <p>{t('Nivel')}: {level(selected)}</p>
    <p>{t('Evidencias consideradas por el modelo canónico:')} {selected.count}.</p>
    <p>{t('Nivel objetivo del puesto:')} {expected(selected)}</p>
    <p className={styles.muted}>{t('El nivel requiere al menos tres evidencias según el modelo actual. No se infiere evolución sin observaciones comparables.')}</p>
    <a className={styles.button} href="/competencies">{t('Consultar evidencias y siguientes acciones')} →</a>
   </>:<p role="status">{t('La competencia ya no pertenece al filtro actual. Cierra el detalle para continuar.')}</p>}
  </dialog>
 </section>;
}
