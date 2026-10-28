import Link from 'next/link';
import type {personalMobility} from '../../lib/orbit-analytics-view';
import styles from './orbit-surface.module.css';
export default function OrbitMobility({data}:{data:ReturnType<typeof personalMobility>}){
 return <section className={styles.panel}><p className={styles.eyebrow}>OBJETIVOS DEL PUESTO ACTUAL</p><h2>Mi preparación observada</h2><p className={styles.muted}>Contrasta los niveles respaldados por evidencia suficiente con los objetivos de tu perfil asignado. No se calcula idoneidad laboral ni se concede una certificación.</p>
  {data===null?<p role="status">Sin datos disponibles para evaluar los objetivos.</p>:!data.targets.length?<p>Sin objetivos de puesto disponibles para estos filtros.</p>:<>
   <p>{data.met} de {data.targets.length} competencias objetivo alcanzadas · {data.gaps} con brecha observada · {data.unknown} sin evidencia suficiente.</p>
   <div className={styles.scroll} tabIndex={0} role="region" aria-label="Brechas frente al puesto asignado"><table><caption>Objetivos y brechas de desarrollo</caption><thead><tr><th scope="col">Competencia</th><th scope="col">Nivel observado</th><th scope="col">Objetivo</th><th scope="col">Brecha</th></tr></thead><tbody>{data.targets.map(c=><tr key={c.key}><th scope="row">{c.name}</th><td>{c.level===null?'Sin evidencia suficiente':c.level+'/4'}</td><td>{c.expected}/4</td><td>{c.gap===null?'No evaluable':c.gap===0?'Objetivo alcanzado':c.gap+' niveles por desarrollar'}</td></tr>)}</tbody></table></div>
  </>}
  <div className={styles.actions}><Link prefetch={false} className={styles.button} href="/role-training/career-map">Explorar rutas profesionales →</Link><Link prefetch={false} className={styles.button} href="/competencies">Revisar evidencia y refuerzos →</Link></div>
 </section>;
}
