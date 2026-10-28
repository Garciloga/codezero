import type {OrbitBusinessView} from '../../lib/orbit-bi-view';
import {organizationActivityHeatmap,type OrganizationHeatmapLevel} from '../../lib/orbit-business-heatmap';
import {serverTranslator} from '../../lib/localization/server';
import styles from './orbit-surface.module.css';

const LEVEL_LABELS={
 'missing':'Sin observación',
 0:'Sin eventos',
 1:'Actividad baja',
 2:'Actividad moderada',
 3:'Actividad alta',
 4:'Actividad máxima',
} as const;
const labelFor=(level:OrganizationHeatmapLevel)=>LEVEL_LABELS[level===null?'missing':level];

/** Aggregates already present in authorized organization trend, no new read,
 * no team/person/competency drilldown, no exact daily values serialized. */
export default async function OrbitBusinessHeatmap({data}:{data:OrbitBusinessView}){
 const heatmap=organizationActivityHeatmap(data);
 if(!heatmap)return null;
 const t=await serverTranslator();
 // Position the days by UTC weekday (Monday=first row). A compact 7-row
 // calendar avoids hundreds of tall mobile tiles for 90/180-day windows.
 const mondayOffset=(new Date(heatmap.cells[0].day+'T00:00:00.000Z').getUTCDay()+6)%7;
 return <section className={styles.panel} aria-label={t('Mapa de calor de actividad empresarial')}>
  <h2>{t('Mapa de calor de actividad empresarial')}</h2>
  <p className={styles.muted}>{t('Intensidad relativa de eventos diarios de toda la organización, sin desglose por equipos ni personas.')}</p>
  <p className={styles.notice}>{t('Días con observación:')} <strong>{heatmap.observedDays} / {heatmap.cells.length}</strong>. {t('Un día sin observación no se interpreta como cero eventos.')}</p>
  {heatmap.observedDays===0
   ?<p className={styles.notice} role="status">{t('No hay observaciones de actividad para este periodo. No se dibuja una intensidad ficticia.')}</p>
   :<div className={styles.organizationHeatmapViewport} role="region" tabIndex={0} aria-label={t('Actividad diaria en el periodo UTC')}>
    <ul className={styles.organizationHeatmapGrid} aria-label={t('Actividad diaria en el periodo UTC')}>
     {heatmap.cells.map((cell,index)=>{
      const slot=mondayOffset+index;
      return <li key={cell.day} className={styles.organizationHeatmapCell} data-level={cell.level===null?'missing':cell.level}
       style={{gridColumn:Math.floor(slot/7)+1,gridRow:slot%7+1}}>
       <time dateTime={cell.day}>{cell.day.slice(5)}</time>
       <span>{t(labelFor(cell.level))}</span>
      </li>;
     })}
    </ul>
   </div>}
  <p className={styles.muted}>{t('Cada columna representa una semana; las filas van de lunes a domingo.')}</p>
  <p className={styles.muted}>{t('La escala es relativa al periodo seleccionado; no permite comparar intensidades entre periodos ni medir competencias profesionales.')}</p>
 </section>;
}
