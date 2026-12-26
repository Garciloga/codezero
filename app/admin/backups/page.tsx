import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import LocalizedContent from '../../components/localization/server';
import {createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import {workspaceProductionEnabled} from '../../../lib/workspace-sandbox';
import {buttonClass} from '../../ui';
import styles from '../owner-records.module.css';
export const dynamic='force-dynamic';
export default async function OwnerBackups(){
 if(!workspaceProductionEnabled())notFound();
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 const hasPrivateBlob=Boolean(process.env.BLOB_READ_WRITE_TOKEN);
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <div className={styles.header}><div className="gx-heading">
    <p className="gx-eyebrow">ADMINISTRACIÓN · SOLO PROPIETARIO</p><h1>Respaldo y recuperación</h1>
    <p className="muted">Inventario de seguridad, configuración de copias externas y protocolos de restauración.</p>
  </div><Link className={buttonClass({variant:'secondary'})} href="/admin">Volver a Administración</Link></div>
  <section className={styles.statusGrid} aria-label="Estado del sistema de respaldos">
   <article className={styles.statusCard}><h2>Destino privado</h2><p><strong>{hasPrivateBlob?'Conectado a Vercel Blob':'Conexión pendiente'}</strong></p>
    <p className="muted">Es una ubicación distinta a Supabase. La conexión no acredita que exista una copia válida.</p></article>
   <article className={styles.statusCard}><h2>Datos protegidos</h2><p><strong>Sin copia completa certificada</strong></p>
    <p className="muted">Se requiere un pg_dump real y una copia íntegra de Storage con manifiesto cifrado.</p></article>
   <article className={styles.statusCard}><h2>Restauración</h2><p><strong>Pendiente de simulacro</strong></p>
    <p className="muted">Nunca restaurar directamente sobre datos de producción sin revisión.</p></article>
  </section>
  <section className={styles.section}>
   <h2>Componentes que exige la copia</h2>
   <p>PostgreSQL (public, codezero_private, auth, storage), todos los buckets y objetos de Supabase Storage, código GitHub y configuraciones de recuperación externas. Stripe y servicios externos se concilian por separado.</p>
   <p><strong>Regla:</strong> las copias parciales o sin marcador firmado por integridad no se consideran recuperables.</p>
  </section>
  <section className={styles.section}>
   <h2>Control y evidencias</h2>
   <ul className={styles.linkList}>
    <li><a href="https://drive.google.com/drive/folders/12zg-ahrSTY0puVYkiXUMNR-05Hz5kiZq" target="_blank" rel="noopener noreferrer">Inventario maestro de recuperación en Google Drive</a></li>
    <li><a href="https://github.com/Garciloga/codezero/actions/workflows/garciloga-offsite-backup.yml" target="_blank" rel="noopener noreferrer">Copias de solo lectura en GitHub Actions</a></li>
    <li><a href="https://github.com/Garciloga/codezero/blob/main/docs/operations/GARCILOGA_BACKUPS_RECOVERY_20261029.md" target="_blank" rel="noopener noreferrer">Guía de respaldo y restauración</a></li>
    <li><a href="https://supabase.com/dashboard/project/kwfzhpapvpdatdfwhouf/database/backups" target="_blank" rel="noopener noreferrer">Respaldo administrado de Supabase (verificar plan e historial)</a></li>
   </ul>
  </section>
  <section className={styles.section}>
   <h2>Activación segura</h2>
   <p>El primer respaldo debe iniciarse manualmente con los secretos configurados en GitHub y verificarse por descifrado y restauración aislada. Solo después se habilita la variable de ejecución diaria.</p>
   <p className="muted">No se muestran tokens, contraseñas, rutas privadas de clientes ni objetos cifrados desde este panel. El historial de respaldos no se infiere de la presencia de un almacén vacío.</p>
  </section>
 </main></LocalizedContent>;
}
