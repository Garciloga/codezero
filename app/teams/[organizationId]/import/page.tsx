import {notFound} from 'next/navigation';
import Link from 'next/link';
import {operationsImportCompany} from '../../../../lib/operations-server';
import {companyCapacity} from '../../../../lib/company-server';
import ImportStaging from '../../../components/enterprise/import-staging';
import TeamImport from '../../../components/enterprise/team-import';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import LocalizedContent from '../../../components/localization/server';
import styles from '../team-journey.module.css';
export default async function ImportPage({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params,session=await operationsImportCompany(org);if(!session)notFound();
 const capacity=await companyCapacity(org);
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <header className={styles.hero}><div><p className={styles.eyebrow}>PERSONAS · ALTA MASIVA</p><h1>Alta masiva por Excel</h1><p translate="no">{session.company.name}</p></div><div className={styles.actions}><Link className="btn secondary" href={`/teams/${org}`}>Volver a mi compañía</Link><Link className="btn secondary" href={`/teams/${org}/licenses`}>Licencias</Link></div></header>
  <div className={styles.introGrid}>
   <div className={styles.metric}><span>Asientos disponibles</span><strong>{capacity.available}</strong></div>
   <section className={styles.panel}><h2>Antes de importar</h2><p>Columnas aceptadas:</p><ul className="gds-check-list"><li><strong>correo</strong> (obligatoria)</li><li>nombre</li><li>rol (colaborador, supervisor, gerente o administrador)</li><li>puesto</li><li>equipo</li><li>reporta a (correo de un jefe que ya sea miembro)</li></ul><p>Crea los equipos en Configuración antes de importar.</p></section>
  </div>
  <ol className={styles.steps}><li><TeamImport org={org}/></li><li><ImportStaging org={org}/></li></ol>
 </main></LocalizedContent>;
}
