import {DashboardValue} from '../components/platform-value';
import Link from 'next/link';
import PlatformHome,{type PlatformHomeData} from './platform-home';
import styles from '../components/orbit-surface.module.css';
import hub from './orbit-action-hub.module.css';
import SmartWelcomeBrief from '../components/smart-welcome-brief';
import type {WelcomeLocale} from '../../lib/smart-welcome';
/** Platform operations stay behind the existing requireAdmin check in Inicio. */
export default function OrbitPlatformHome({data,locale='es'}:{data:PlatformHomeData;locale?:WelcomeLocale}){
 return <div className={styles.surface+' '+hub.home} data-orbit-version="3" data-vision-master="platform"><SmartWelcomeBrief locale={locale} signals={{view:'platform',organizations:data.organizations}}/><header className={`${styles.hero} ${styles.heroDesktop}`}><div className={styles.heroCopy}><p className={styles.eyebrow}>GARCILOGA · OPERACIÓN DE PLATAFORMA</p><h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1><p className={styles.muted}>Tu panorama operativo. Los datos de aprendizaje de cada empresa mantienen su autorización independiente.</p><Link prefetch={false} className={styles.button} href="/admin">Abrir administración →</Link></div><aside className={styles.heroSpotlight} aria-label="Resumen operativo"><span className={styles.heroSpotlightLabel}>ORGANIZACIONES</span><strong>{data.organizations??'—'}</strong><p>Entornos registrados en la plataforma</p><Link prefetch={false} href="/admin/clients">Gestionar clientes →</Link></aside></header>
 <section className={hub.actionHub} aria-label="Centro de acciones de administración">
  <Link prefetch={false} className={hub.actionCard+' '+hub.actionPrimary} href="/admin/clients">
   <span className={hub.actionEyebrow}>ORGANIZACIONES</span>
   <strong>{data.organizations===null?'Consulta no disponible':data.organizations+' entornos registrados'}</strong>
   <span className={hub.actionDescription}>Gestiona clientes sin acceder a contenido privado de aprendizaje.</span>
   <span className={hub.actionButton}>Administrar clientes →</span>
  </Link>
  <Link prefetch={false} className={hub.actionCard} href="/admin/metrics">
   <span className={hub.actionEyebrow}>ANALÍTICA OPERATIVA</span>
   <strong>Indicadores de plataforma</strong>
   <span className={hub.actionDescription}>Revisa las métricas disponibles para tu rol de administración.</span>
   <span className={hub.actionFooter}>Abrir indicadores →</span>
  </Link>
  <Link prefetch={false} className={hub.actionCard} href="/inicio?vista=alumno">
   <span className={hub.actionEyebrow}>DESARROLLO PERSONAL</span>
   <strong>Mi aprendizaje</strong>
   <span className={hub.actionDescription}>Accede a tu propia ruta sin mezclarla con datos operativos.</span>
   <span className={hub.actionFooter}>Continuar formación →</span>
  </Link>
 </section>
 <section className={hub.actionHub} aria-label="Operación comercial de la suite">
  <Link prefetch={false} className={hub.actionCard} href="/admin/crm"><span className={hub.actionEyebrow}>HARKAT · CRM</span><strong>Operación comercial</strong><span className={hub.actionDescription}>Prospectos, solicitudes, contratos y seguimiento de clientes y headhunting.</span><span className={hub.actionFooter}>Abrir Harkat →</span></Link>
  {data.isOwner && <Link prefetch={false} className={hub.actionCard} href="/admin/direccion/finanzas"><span className={hub.actionEyebrow}>FINANZAS</span><strong>Ingresos, gastos y conciliación</strong><span className={hub.actionDescription}>Control financiero desde el área privada del dueño.</span><span className={hub.actionFooter}>Abrir finanzas →</span></Link>}
 </section>
 <section className={styles.metrics} aria-label="Indicadores operativos de plataforma">{[['Usuarios registrados',data.users],['Nuevos usuarios',data.newUsers],['Organizaciones',data.organizations],['Visitas registradas',data.visits]].map(([label,value])=><article className={styles.metric} key={label}><span>{label}</span><strong>{value===null?'—':value}</strong><small>Lectura operativa autorizada</small></article>)}</section>
 <DashboardValue view="platform" locale={locale}/>
 <nav className={styles.actions} aria-label="Accesos operativos"><Link prefetch={false} className={styles.button} href="/admin/clients">Clientes →</Link><Link prefetch={false} className={styles.button} href="/admin/metrics">Indicadores →</Link><Link prefetch={false} className={styles.button} href="/inicio?vista=alumno">Mi desarrollo →</Link></nav>
 <details className={styles.panel}><summary>Consultar operación detallada</summary><PlatformHome data={data}/></details>
 </div>;
}

