import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../../crm-pro.css';
import {buttonClass} from '../../../../ui';
import styles from '../crm-settings.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Consentimiento de correo',robots:{index:false,follow:false}};
const fmt=(s:string|null)=>s?new Date(s).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'—';
type Props={searchParams:Promise<{result?:string}>};
export default async function HarkatConsentPage({searchParams}:Props){
 const staff=await operationsStaff();
 if(!staff){
  const {data:{user}}=await getServerUser();
  if(!user)redirect('/login?next=/admin/crm/comunicaciones');
  notFound();
 }
 if(staff.profile.role!=='owner'||await supportSession())notFound();
 const {result}=await searchParams;
 const admin=createAdminSupabase();
 const [prefs,audit]=await Promise.all([
  admin.from('harkat_communication_preferences')
   .select('email,marketing_opt_in_at,marketing_consent_source,marketing_opt_out_at,blocked_at,updated_at')
   .order('updated_at',{ascending:false}).limit(40),
  admin.from('harkat_communication_preference_audit')
   .select('id,email,action,evidence,created_at')
   .order('created_at',{ascending:false}).limit(30)
 ]);
 return <main className={`wrap crm-x crm-owner-ui ${styles.page}`}>
  <header className={`crm-head ${styles.header}`}>
   <div className="gx-heading">
    <p className="gx-eyebrow">Harkat · Centro de Comunicaciones</p>
    <h1>Consentimientos y exclusiones</h1>
    <p className="crm-sub">Solo el propietario puede registrar evidencia individual. Importar un prospecto, convertirlo en cliente o guardar su correo no constituye autorización comercial.</p>
   </div>
   <nav className={styles.actions}><Link className={buttonClass({variant:'secondary'})} href="/admin/crm/comunicaciones">Volver al centro</Link></nav>
  </header>
  {result==='saved'&&<p role="status" className="crm-card">Preferencia guardada con registro de auditoría. No se envió ningún correo.</p>}
  {result==='evidence_required'&&<p role="alert" className="crm-card">Para registrar consentimiento se requiere evidencia verificable y confirmar expresamente que el contacto aceptó recibir comunicaciones.</p>}
  {result==='not_saved'&&<p role="alert" className="crm-card">No se guardó. Verifica que el contacto exista en Harkat y que no tenga una baja, rebote, bloqueo o queja previa. No se reactivan destinatarios suprimidos automáticamente.</p>}
  {result==='invalid'&&<p role="alert" className="crm-card">Revisa el correo y la acción solicitada.</p>}
  <section className={`crm-card ${styles.panel}`}>
   <h2>Actualizar preferencia individual</h2>
   <form method="post" action="/api/admin/crm/comunicaciones/preferencias" className={styles.form}>
    <label>Correo de contacto existente en Harkat
     <input name="email" type="email" maxLength={254} required placeholder="contacto@empresa.com" autoComplete="off"/>
    </label>
    <label>Acción
     <select name="action" required defaultValue="consent_recorded">
      <option value="consent_recorded">Registrar consentimiento comercial verificado</option>
      <option value="marketing_opt_out">Cancelar correos comerciales</option>
      <option value="delivery_blocked">Bloquear todo tipo de entrega</option>
     </select>
    </label>
    <label>Evidencia (obligatoria para registrar consentimiento)
     <textarea name="evidence" maxLength={250} rows={3}
      placeholder="Ejemplo: formulario de contacto completado voluntariamente el 09/11/2026, referencia interna verificable."/>
    </label>
    <label className={styles.checkOption}>
     <input type="checkbox" name="attested" value="yes"/>
     Confirmo que existe autorización expresa y verificable de este contacto. No marcar para importaciones de Apollo, listas compradas o correos obtenidos sin consentimiento.
    </label>
    <div><button type="submit" className={buttonClass({})}>Guardar preferencia, sin enviar</button></div>
   </form>
   <p className="crm-muted">No se admite desbloquear rebotes, quejas o bajas anteriores desde este formulario. Esos casos necesitan un proceso separado de revisión y reconsentimiento.</p>
  </section>
  <section className={`crm-card ${styles.panel}`}>
   <h2>Últimas preferencias</h2>
   {prefs.error?<p role="alert">No se pudieron consultar las preferencias. Revisa la migración y permisos.</p>:
    !prefs.data?.length?<p className="crm-muted">Todavía no hay autorizaciones comerciales documentadas. No se considerará elegible automáticamente a ningún prospecto.</p>:
    <div className={styles.tableScroll} role="region" aria-label="Últimas preferencias comerciales" tabIndex={0}><table><thead><tr>
     <th scope="col">Contacto</th><th scope="col">Estado de marketing</th><th scope="col">Fuente verificada</th><th scope="col">Actualización</th>
    </tr></thead><tbody>{prefs.data.map(p=><tr key={p.email}>
     <td>{p.email}</td>
     <td><strong>{p.blocked_at?'Bloqueado':p.marketing_opt_out_at?'Baja solicitada':p.marketing_opt_in_at&&p.marketing_consent_source?'Consentimiento documentado':'Sin autorización confirmada'}</strong></td>
     <td>{p.marketing_consent_source??'—'}</td>
     <td>{fmt(p.updated_at)}</td>
    </tr>)}</tbody></table></div>}
   {(prefs.data?.length??0)===40&&<p className="crm-muted">Se muestran las últimas 40 preferencias. No se presume cobertura completa de la cartera.</p>}
  </section>
  <section className={`crm-card ${styles.panel}`}>
   <h2>Registro de cambios</h2>
   {audit.error?<p role="alert">No se pudo consultar el historial de consentimientos.</p>:
    !audit.data?.length?<p className="crm-muted">Aún no hay cambios manuales registrados.</p>:
    <div className={styles.tableScroll} role="region" aria-label="Registro de cambios de consentimiento" tabIndex={0}><table><thead><tr><th scope="col">Fecha</th><th scope="col">Contacto</th><th scope="col">Acción</th><th scope="col">Evidencia</th></tr></thead><tbody>
     {audit.data.map(x=><tr key={x.id}>
      <td>{fmt(x.created_at)}</td><td>{x.email}</td>
      <td>{x.action==='consent_recorded'?'Consentimiento':x.action==='marketing_opt_out'?'Baja comercial':'Bloqueo general'}</td>
      <td>{x.evidence??'—'}</td>
     </tr>)}
    </tbody></table></div>}
  </section>
 </main>;
}
