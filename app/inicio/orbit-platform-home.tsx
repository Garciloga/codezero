import Link from 'next/link';
import PlatformHome,{type PlatformHomeData} from './platform-home';
import styles from '../components/orbit-surface.module.css';
/** Platform operations stay behind the existing requireAdmin check in Inicio. */
export default function OrbitPlatformHome({data}:{data:PlatformHomeData}){
 return <div className={styles.surface}><header className={`${styles.hero} ${styles.heroDesktop}`}><div className={styles.heroCopy}><p className={styles.eyebrow}>GARCILOGA · OPERACIÓN DE PLATAFORMA</p><h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1><p className={styles.muted}>Tu panorama operativo. Los datos de aprendizaje de cada empresa mantienen su autorización independiente.</p><Link prefetch={false} className={styles.button} href="/admin">Abrir administración →</Link><aside className={styles.heroSpotlight} aria-label="Resumen operativo"><span className={styles.heroSpotlightLabel}>ORGANIZACIONES</span><strong>{data.organizations??'—'}</strong><p>Entornos registrados en la plataforma</p><Link prefetch={false} href="/admin/clients">Gestionar clientes →</Link></aside></div></header>
 <section className={styles.metrics} aria-label="Indicadores operativos de plataforma">{[['Usuarios registrados',data.users],['Nuevos usuarios',data.newUsers],['Organizaciones',data.organizations],['Visitas registradas',data.visits]].map(([label,value])=><article className={styles.metric} key={label}><span>{label}</span><strong>{value===null?'—':value}</strong><small>Lectura operativa autorizada</small></article>)}</section>
 <nav className={styles.actions} aria-label="Accesos operativos"><Link prefetch={false} className={styles.button} href="/admin/clients">Clientes →</Link><Link prefetch={false} className={styles.button} href="/admin/metrics">Indicadores →</Link><Link prefetch={false} className={styles.button} href="/inicio?vista=alumno">Mi desarrollo →</Link></nav>
 <details className={styles.panel}><summary>Consultar operación detallada</summary><PlatformHome data={data}/></details>
 </div>;
}
