import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../lib/workspace-server';
import {isUuid} from '../../../lib/workspace-sandbox';
import {evolutionFeatureEnabled} from '../../../lib/roadmap-foundations/evolution-feature-policy';
import ImportPreviewClient from './import-preview-client';
import ImportLifecycleClient from './import-lifecycle-client';
import styles from '../../components/orbit-surface.module.css';
import own from './import-preview.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Previsualizar importación · Garciloga',robots:{index:false,follow:false}};

/** No administration by platform-global roles. A fresh RLS session must be
 * active in precisely this organization. No data is imported on page load. */
export default async function ImportPreviewPage({searchParams}:{
  searchParams:Promise<{organization_id?:string}>
}){
  if(!evolutionFeatureEnabled('F4'))notFound();
  const q=await searchParams;
  if(!isUuid(q.organization_id))notFound();
  const session=await workspaceUser();
  if(!session)redirect('/login');
  const [{data:member,error:memberError},{data:org,error:orgError}]=await Promise.all([
    session.supabase.from('organization_memberships').select('user_id,organization_id,active,role')
      .eq('organization_id',q.organization_id).eq('user_id',session.user.id)
      .eq('active',true).maybeSingle(),
    session.supabase.from('organizations').select('id,name,active')
      .eq('id',q.organization_id).eq('active',true).maybeSingle(),
  ]);
  if(memberError||orgError||!member||!org||
     member.user_id!==session.user.id||member.organization_id!==q.organization_id||
     member.active!==true||org.id!==q.organization_id||org.active!==true||
     !['owner','admin'].includes(member.role))notFound();
  // The preview remains read-only, independent of whether durable intent
  // administration is eventually enabled. No staging controls appear unless
  // a third separate flag is explicitly set inside the sandbox.
  const allowIntents=process.env.GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1';
  const allowStaging=allowIntents&&process.env.GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1';
  const allowHandoff=allowStaging&&process.env.GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW==='1';
  const allowActivationPreview=allowHandoff&&process.env.GARCILOGA_EVOLUTION_IMPORT_ACTIVATION_PREVIEW==='1';
  return <main className={styles.surface+' '+own.root}>
    <section className={styles.hero}>
      <p className={styles.eyebrow}>Garciloga · Operación empresarial · Evolution</p>
      <h1>Previsualizar importación</h1>
      <p className={styles.muted}>Verifica usuarios y equipos antes de realizar cualquier alta. Esta vista solo revisa datos: no guarda el archivo, no invita personas ni cambia permisos.</p>
      <span className={own.tag}>Laboratorio privado · Previsualización sin escrituras</span>
    </section>
    <section className={styles.panel}>
      <h2>Archivo de personal</h2>
      <p className={styles.muted}>Organización: {org.name}. Utiliza CSV UTF-8 con los encabezados externalEmployeeId, email, teamCode y positionKey. Se permiten hasta 100 filas por previsualización.</p>
      <ImportPreviewClient organizationId={q.organization_id}/>
    </section>
    {allowIntents&&<section className={styles.panel}>
      <h2>Gestión administrativa de lotes</h2>
      <p className={styles.muted}>Registra y consulta intenciones de importación.
        Aprobar una intención no crea usuarios ni envía invitaciones.
        El historial conserva revisiones sin mostrar datos personales del CSV.</p>
      <span className={own.tag}>Laboratorio · Operación controlada</span>
      <ImportLifecycleClient organizationId={q.organization_id} allowStaging={allowStaging}
        allowHandoff={allowHandoff} allowActivationPreview={allowActivationPreview}/>
    </section>}
    <section className={styles.panel}>
      <h2>Protección de datos</h2>
      <p className={styles.muted}>El contenido se analiza temporalmente en el navegador y se envía al servidor únicamente al solicitar la revisión. El resultado muestra números de fila y códigos de error; no publica los correos de las personas importadas. Una huella de revisión no constituye aprobación ni autoriza a ejecutar un lote.</p>
    </section>
  </main>;
}
