import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {
 HARKAT_AUDIENCES,HARKAT_AUDIENCE_LABELS,HARKAT_CATEGORIES,HARKAT_CATEGORY_LABELS,
 isHarkatAudience,isHarkatCategory,validAudienceCategory,previewHarkatAudience,
 type HarkatAccount,type HarkatContract,type HarkatOrganization,type HarkatPreference
} from '../../../../lib/harkat/communications-audience';
import HarkatEmailEditor from './email-editor';
import {harkatMailReadiness} from '../../../../lib/harkat/communications-readiness';
import '../crm-premium.css';
import '../crm-owner-premium.css';
import '../crm-pro.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Centro de comunicaciones',robots:{index:false,follow:false}};
type Params={audience?:string;category?:string;result?:string};
type Draft={id:string;title:string;subject:string;audience:string;category:string;created_at:string;status:string};
const date=(s:string)=>new Date(s).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'});

export default async function HarkatCommunications({searchParams}:{searchParams:Promise<Params>}){
 const staff=await operationsStaff();
 if(!staff){
  const {data:{user}}=await getServerUser();
  if(!user)redirect('/login?next=/admin/crm/comunicaciones');
  notFound();
 }
 if(staff.profile.role!=='owner'||await supportSession())notFound();
 const sp=await searchParams;
 const audience=isHarkatAudience(sp.audience)?sp.audience:'clients';
 const category=isHarkatCategory(sp.category)?sp.category:'product_update';
 const valid=validAudienceCategory(audience,category);
 const admin=createAdminSupabase();
 const readiness=harkatMailReadiness();
 const [accounts,organizations,contracts,archives,preferences,drafts]=await Promise.all([
  admin.from('crm_accounts').select('id,name,stage,organization_id,crm_contacts(full_name,email)').order('id').limit(1001),
  admin.from('organizations').select('id,active').order('id').limit(1001),
  admin.from('organization_contracts').select('organization_id,active,valid_until').order('organization_id').limit(1001),
  admin.from('crm_outbound_account_archives').select('account_id').order('account_id').limit(1001),
  admin.from('harkat_communication_preferences').select('email,marketing_opt_in_at,marketing_consent_source,marketing_opt_out_at,blocked_at').order('email').limit(1001),
  admin.from('harkat_communication_campaigns').select('id,title,subject,audience,category,status,created_at').order('created_at',{ascending:false}).limit(30),
 ]);
 const missingCore=Boolean(accounts.error||organizations.error||contracts.error||archives.error);
 const incomplete=[accounts,organizations,contracts,archives,preferences].some(x=>(x.data?.length??0)>1000);
 const preferencesAvailable=!preferences.error;
 const draftsAvailable=!drafts.error;
 const snapshot=!missingCore&&valid?previewHarkatAudience({
  accounts:(accounts.data??[]).slice(0,1000) as HarkatAccount[],
  organizations:(organizations.data??[]).slice(0,1000) as HarkatOrganization[],
  contracts:(contracts.data??[]).slice(0,1000) as HarkatContract[],
  archivedAccountIds:(archives.data??[]).slice(0,1000).map(x=>x.account_id),
  preferences:(preferences.data??[]).slice(0,1000) as HarkatPreference[],
  audience,category,today:new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City'}).format(new Date())
 }):null;
 return <LocalizedContent><main className="wrap crm-x crm-owner-ui">
  <header className="crm-head">
   <div className="gx-heading">
    <p className="gx-eyebrow">Harkat · Uso exclusivo del propietario</p>
    <h1>Centro de comunicaciones</h1>
    <p className="crm-sub">Prepara mensajes para prospectos, clientes activos, oportunidades perdidas y clientes que cancelaron. Puedes redactar y gestionar permisos documentados; las campañas no se enviarán hasta activar expresamente el motor de entrega.</p>
   </div>
   <nav className="crm-links" aria-label="Regresar a Harkat"><Link href="/admin/crm">Volver a Harkat</Link><Link href="/admin/crm/comunicaciones/preferencias">Consentimientos y bajas</Link><Link href="/admin/communications">Comunicados dentro de la plataforma</Link></nav>
  </header>

  <section className="crm-card">
   <h2>Preparación del envío corporativo</h2>
   <p className="crm-muted">El remitente de Harkat es isaac.garciloga@garciloga.com. La configuración del servidor y los permisos comerciales se comprueban por separado: una clave presente no significa que el correo esté listo para enviarse ni que la función esté habilitada.</p>
   <details>
    <summary>Consultar controles técnicos sin mostrar credenciales</summary>
    <div style={{overflowX:'auto',marginTop:12}}>
     <table><thead><tr><th>Control</th><th>Configuración</th><th>Condición</th></tr></thead><tbody>
     {readiness.map(x=><tr key={x.label}><td><strong>{x.label}</strong></td>
      <td>{x.configured?'Configurado':'Pendiente o desactivado'}</td><td>{x.detail}</td></tr>)}
     </tbody></table>
    </div>
   </details>
  </section>
  {sp.result==='saved'&&<p role="status" className="crm-card">Borrador guardado. No se envió ningún correo.</p>}
  {sp.result==='invalid'&&<p role="alert" className="crm-card">Revisa el público, tipo de mensaje y longitud del contenido.</p>}
  {sp.result==='unavailable'&&<p role="alert" className="crm-card">No fue posible guardar. Comprueba que la migración del Centro de Comunicaciones esté instalada.</p>}
  <section className="crm-card">
   <h2>1. Elegir destinatarios</h2>
   <form method="get" className="grid grid2">
    <label>Público
     <select name="audience" defaultValue={audience}>{HARKAT_AUDIENCES.map(x=><option key={x} value={x}>{HARKAT_AUDIENCE_LABELS[x]}</option>)}</select>
    </label>
    <label>Tipo de comunicación
     <select name="category" defaultValue={category}>{HARKAT_CATEGORIES.map(x=><option key={x} value={x}>{HARKAT_CATEGORY_LABELS[x]}</option>)}</select>
    </label>
    <button className="btn" type="submit">Calcular audiencia</button>
   </form>
   {!valid&&<p role="alert">Los avisos de servicio y urgentes solamente se pueden dirigir a clientes activos. Para recuperar perdidos o churn, elige una comunicación comercial o de novedades.</p>}
   {missingCore&&<p role="alert">No se pudo consultar la cartera de Harkat. No se mostrarán cifras estimadas.</p>}
   {incomplete&&<p role="alert">Hay más de 1,000 registros en alguna fuente. La vista está incompleta y no debe utilizarse para un envío.</p>}
   {!preferencesAvailable&&<p role="status">La base de consentimientos todavía no está disponible. No hay destinatarios comerciales autorizados verificables.</p>}
   {snapshot&&<>
    <div className="grid grid4" aria-label="Resumen de audiencia">
     <article className="crm-kpi"><small>Empresas del segmento</small><b>{snapshot.accountCount}</b></article>
     <article className="crm-kpi"><small>Correos únicos encontrados</small><b>{snapshot.contactCount}</b></article>
     <article className="crm-kpi"><small>Destinatarios admisibles según el registro</small><b>{preferencesAvailable&&!incomplete?snapshot.eligible.length:'—'}</b></article>
     <article className="crm-kpi"><small>Sin permiso comercial documentado</small><b>{preferencesAvailable?snapshot.missingConsent:'—'}</b></article>
    </div>
    <p className="crm-muted">Exclusiones: {snapshot.blocked} bloqueados globalmente · {snapshot.archivedAccounts} cuentas archivadas · {snapshot.duplicates} correos repetidos · {snapshot.missingEmails} contactos sin correo · {snapshot.invalidEmails} correos inválidos. Clientes ganados sin empresa verificable: {snapshot.unverifiedCustomers} (fuera de la audiencia).</p>
    <h3>Vista previa de destinatarios admisibles (máximo 10)</h3>
    {preferencesAvailable&&!incomplete&&snapshot.eligible.length?
      <div style={{overflowX:'auto'}}><table><thead><tr><th>Empresa</th><th>Contacto</th><th>Correo</th></tr></thead>
      <tbody>{snapshot.eligible.slice(0,10).map(x=><tr key={x.email}><td>{x.account_name}</td><td>{x.contact_name??'Sin nombre'}</td><td>{x.email}</td></tr>)}</tbody></table></div>
     :<p className="crm-muted">Sin destinatarios autorizados verificables para esta selección. No se puede asumir consentimiento a partir de un correo en CRM.</p>}
   </>}
  </section>

  <section className="crm-card">
   <h2>2. Redactar y guardar</h2>
   <p className="crm-muted">Este formulario solo crea borradores internos. Las campañas no se programan ni envían y no generan cargos.</p>
   <form action="/api/admin/crm/comunicaciones" method="post" className="grid">
    <input type="hidden" name="audience" value={audience}/><input type="hidden" name="category" value={category}/>
    <label>Nombre interno de la campaña<input name="title" required minLength={3} maxLength={160} placeholder="Novedades para clientes — noviembre"/></label>
    <label>Asunto del correo<input name="subject" required minLength={3} maxLength={180} placeholder="Conoce las novedades de Garciloga"/></label>
    <HarkatEmailEditor initial="" inlineImages={[]}/>
    <p className="crm-muted">Primero guarda el borrador. Después podrás adjuntar archivos, insertar imágenes y revisar el mensaje completo antes del envío.</p>
    <p className="crm-muted">Segmento: <strong>{HARKAT_AUDIENCE_LABELS[audience]}</strong> · Tipo: <strong>{HARKAT_CATEGORY_LABELS[category]}</strong>. Los mensajes comerciales deberán incluir identificación de Garciloga, aviso de privacidad y mecanismo de baja antes de habilitar envíos.</p>
    <div><button className="btn" type="submit" disabled={!valid||missingCore||incomplete||!draftsAvailable}>Guardar borrador (sin enviar)</button></div>
   </form>
  </section>

  <section className="crm-card">
   <h2>3. Historial de borradores</h2>
   {!draftsAvailable?<p role="status">Repositorio de borradores no disponible; falta aplicar o verificar la migración.</p>:
    !(drafts.data??[]).length?<p className="crm-muted">Todavía no hay campañas guardadas.</p>:
     <div style={{overflowX:'auto'}}><table><thead><tr><th>Fecha</th><th>Campaña</th><th>Segmento</th><th>Tipo</th><th>Estado</th></tr></thead><tbody>
      {(drafts.data??[] as Draft[]).map(d=><tr key={d.id}><td>{date(d.created_at)}</td><td><Link href={'/admin/crm/comunicaciones/'+d.id}><strong>{d.title}</strong></Link><small className="crm-muted" style={{display:'block'}}>{d.subject}</small></td><td>{HARKAT_AUDIENCE_LABELS[d.audience as keyof typeof HARKAT_AUDIENCE_LABELS]??d.audience}</td><td>{HARKAT_CATEGORY_LABELS[d.category as keyof typeof HARKAT_CATEGORY_LABELS]??d.category}</td><td>{d.status==='prepared'?'Lista preparada · sin enviar':d.status==='queued'?'Programada · consulta entregas':d.status==='paused'?'En pausa':d.status==='completed'?'Distribución procesada · consultar entregas':'Borrador · sin enviar'}</td></tr>)}
     </tbody></table></div>
   }
  </section>
 </main></LocalizedContent>;
}
