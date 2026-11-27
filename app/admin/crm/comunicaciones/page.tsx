import Link from 'next/link';
import {buttonClass} from '../../../ui/button';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {
 HARKAT_AUDIENCES,HARKAT_AUDIENCE_LABELS,HARKAT_CATEGORIES,HARKAT_CATEGORY_LABELS,
 isHarkatAudience,isHarkatCategory,validAudienceCategory
} from '../../../../lib/harkat/communications-audience';
import {
 HARKAT_MAIL_LANGUAGES,HARKAT_MAIL_LANGUAGE_NAMES,
 harkatCountryName,harkatCountryOptions,isHarkatCountryCode,isHarkatMailLanguage
} from '../../../../lib/harkat/communications-geography';
import {getCompleteHarkatPreview} from '../../../../lib/harkat/communications-audience-server';
import HarkatEmailEditor from './email-editor';
import {harkatMailReadiness} from '../../../../lib/harkat/communications-readiness';
import '../crm-premium.css';
import '../crm-owner-premium.css';
import '../crm-pro.css';
import './communications.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Centro de comunicaciones',robots:{index:false,follow:false}};
type Params={audience?:string;category?:string;language?:string;country?:string;result?:string};
type Draft={id:string;title:string;subject:string;audience:string;category:string;target_locale:string|null;target_country_code:string|null;created_at:string;status:string};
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
 const language=isHarkatMailLanguage(sp.language)?sp.language:'es';
 const country=isHarkatCountryCode(sp.country)?sp.country:null;
 const admin=createAdminSupabase();
 const readiness=harkatMailReadiness();
 let snapshot:Awaited<ReturnType<typeof getCompleteHarkatPreview>>|null=null;
 let audienceUnavailable=false;
 try{
  if(valid)snapshot=await getCompleteHarkatPreview(admin,audience,category,{language,country});
 }catch{audienceUnavailable=true;}
 const drafts=await admin.from('harkat_communication_campaigns')
  .select('id,title,subject,audience,category,target_locale,target_country_code,status,created_at')
  .order('created_at',{ascending:false}).limit(30);
 const draftsAvailable=!drafts.error;
 const missingCore=audienceUnavailable||(!snapshot&&valid);
 const incomplete=false;
 const preferencesAvailable=!audienceUnavailable;
 return <LocalizedContent><main className="wrap crm-x crm-owner-ui crm-communications">
  <header className="crm-head">
   <div className="gx-heading">
    <p className="gx-eyebrow">Harkat · Uso exclusivo del propietario</p>
    <h1>Centro de comunicaciones</h1>
    <p className="crm-sub">Prepara mensajes para prospectos, clientes activos, oportunidades perdidas y clientes que cancelaron. Puedes redactar y gestionar permisos documentados; las campañas no se enviarán hasta activar expresamente el motor de entrega.</p>
   </div>
   <nav className="crm-links" aria-label="Regresar a Harkat"><Link href="/admin/crm">Volver a Harkat</Link><Link href="/admin/crm/comunicaciones/idiomas">Países e idiomas</Link><Link href="/admin/crm/comunicaciones/preferencias">Consentimientos y bajas</Link><Link href="/admin/communications">Comunicados dentro de la plataforma</Link></nav>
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
    <label>Idioma del correo
     <select name="language" defaultValue={language}>
      {HARKAT_MAIL_LANGUAGES.map(x=><option key={x} value={x}>{HARKAT_MAIL_LANGUAGE_NAMES[x]}</option>)}
     </select>
    </label>
    <label>País del destinatario
     <select name="country" defaultValue={country??''}>
      <option value="">Todos los países con idioma identificado</option>
      {harkatCountryOptions().map(x=><option key={x.code} value={x.code}>{x.name}</option>)}
     </select>
    </label>
        <button className={buttonClass({})} type="submit">Calcular audiencia</button>
   </form>
   {!valid&&<p role="alert">Los avisos de servicio y urgentes solamente se pueden dirigir a clientes activos. Para recuperar perdidos o churn, elige una comunicación comercial o de novedades.</p>}
   {missingCore&&<p role="alert">No se pudo consultar la cartera de Harkat. No se mostrarán cifras estimadas.</p>}
   {snapshot&&snapshot.unidentifiedCountry>0&&<p className="crm-muted">Hay {snapshot.unidentifiedCountry} contactos comercialmente elegibles sin país identificado. No se asignarán automáticamente a ningún idioma ni campaña; clasifícalos en <Link href="/admin/crm/comunicaciones/idiomas">Países e idiomas</Link>.</p>}
   {!preferencesAvailable&&<p role="status">La base de consentimientos todavía no está disponible. No hay destinatarios comerciales autorizados verificables.</p>}
   {snapshot&&<>
    <div className="grid grid4" aria-label="Resumen de audiencia">
     <article className="crm-kpi"><small>Empresas del segmento</small><b>{snapshot.accountCount}</b></article>
     <article className="crm-kpi"><small>Correos únicos encontrados</small><b>{snapshot.contactCount}</b></article>
     <article className="crm-kpi"><small>Destinatarios con país, idioma y permiso</small><b>{preferencesAvailable&&!incomplete?snapshot.eligible.length:'—'}</b></article>
     <article className="crm-kpi"><small>Sin permiso comercial documentado</small><b>{preferencesAvailable?snapshot.missingConsent:'—'}</b></article>
    </div>
    <p className="crm-muted">Idioma elegido: <strong>{HARKAT_MAIL_LANGUAGE_NAMES[language]}</strong>{country?' · '+harkatCountryName(country):' · todos los países identificados'}. Exclusiones: {snapshot.blocked} bloqueados globalmente · {snapshot.archivedAccounts} cuentas archivadas · {snapshot.duplicates} correos repetidos · {snapshot.missingEmails} contactos sin correo · {snapshot.invalidEmails} correos inválidos. Clientes ganados sin empresa verificable: {snapshot.unverifiedCustomers} (fuera de la audiencia).</p>
    <h3>Vista previa de destinatarios admisibles (máximo 10)</h3>
    {preferencesAvailable&&!incomplete&&snapshot.eligible.length?
      <div style={{overflowX:'auto'}}><table><thead><tr><th>Empresa</th><th>Contacto</th><th>País</th><th>Idioma</th><th>Correo</th></tr></thead>
      <tbody>{snapshot.eligible.slice(0,10).map(x=><tr key={x.email}><td>{x.account_name}</td><td>{x.contact_name??'Sin nombre'}</td><td>{x.country_code?harkatCountryName(x.country_code):'Sin identificar'}</td><td>{x.locale?HARKAT_MAIL_LANGUAGE_NAMES[x.locale]:'—'}</td><td>{x.email}</td></tr>)}</tbody></table></div>
     :<p className="crm-muted">Sin destinatarios autorizados verificables para esta selección. No se puede asumir consentimiento a partir de un correo en CRM.</p>}
   </>}
  </section>

  <section className="crm-card">
   <h2>2. Redactar y guardar</h2>
   <p className="crm-muted">Este formulario solo crea borradores internos. Las campañas no se programan ni envían y no generan cargos.</p>
   <form action="/api/admin/crm/comunicaciones" method="post" className="grid">
    <input type="hidden" name="audience" value={audience}/><input type="hidden" name="category" value={category}/><input type="hidden" name="target_locale" value={language}/><input type="hidden" name="target_country_code" value={country??""}/>
    <label>Nombre interno de la campaña<input name="title" required minLength={3} maxLength={160} placeholder="Novedades para clientes — noviembre"/></label>
    <p className="crm-muted">Mensaje en <strong>{HARKAT_MAIL_LANGUAGE_NAMES[language]}</strong>{country?' dirigido a '+harkatCountryName(country):' para todos los países identificados que utilicen ese idioma'}. Escribe el asunto y cuerpo en ese idioma; Harkat no traducirá automáticamente tus palabras ni enviará texto en otro idioma.</p>
    <label>Asunto del correo<input name="subject" required minLength={3} maxLength={180} placeholder="Conoce las novedades de Garciloga"/></label>
    <HarkatEmailEditor initial="" inlineImages={[]}/>
    <p className="crm-muted">Primero guarda el borrador. Después podrás adjuntar archivos, insertar imágenes y revisar el mensaje completo antes del envío.</p>
    <p className="crm-muted">Idioma: <strong>{HARKAT_MAIL_LANGUAGE_NAMES[language]}</strong>. País: <strong>{country?harkatCountryName(country):'Todos los identificados'}</strong>. Segmento: <strong>{HARKAT_AUDIENCE_LABELS[audience]}</strong> · Tipo: <strong>{HARKAT_CATEGORY_LABELS[category]}</strong>. Los mensajes comerciales deberán incluir identificación de Garciloga, aviso de privacidad y mecanismo de baja antes de habilitar envíos.</p>
    <div><button className={buttonClass({})} type="submit" disabled={!valid||missingCore||incomplete||!draftsAvailable}>Guardar borrador (sin enviar)</button></div>
   </form>
  </section>

  <section className="crm-card">
   <h2>3. Historial de borradores</h2>
   {!draftsAvailable?<p role="status">Repositorio de borradores no disponible; falta aplicar o verificar la migración.</p>:
    !(drafts.data??[]).length?<p className="crm-muted">Todavía no hay campañas guardadas.</p>:
     <div style={{overflowX:'auto'}}><table><thead><tr><th>Fecha</th><th>Campaña</th><th>País</th><th>Idioma</th><th>Segmento</th><th>Tipo</th><th>Estado</th></tr></thead><tbody>
      {(drafts.data??[] as Draft[]).map(d=><tr key={d.id}><td>{date(d.created_at)}</td><td><Link href={'/admin/crm/comunicaciones/'+d.id}><strong>{d.title}</strong></Link><small className="crm-muted" style={{display:'block'}}>{d.subject}</small></td><td>{d.target_country_code?harkatCountryName(d.target_country_code):'Todos'}</td><td>{isHarkatMailLanguage(d.target_locale)?HARKAT_MAIL_LANGUAGE_NAMES[d.target_locale]:'Sin asignar'}</td><td>{HARKAT_AUDIENCE_LABELS[d.audience as keyof typeof HARKAT_AUDIENCE_LABELS]??d.audience}</td><td>{HARKAT_CATEGORY_LABELS[d.category as keyof typeof HARKAT_CATEGORY_LABELS]??d.category}</td><td>{d.status==='prepared'?'Lista preparada · sin enviar':d.status==='queued'?'Programada · consulta entregas':d.status==='paused'?'En pausa':d.status==='completed'?'Distribución procesada · consultar entregas':'Borrador · sin enviar'}</td></tr>)}
     </tbody></table></div>
   }
  </section>
 </main></LocalizedContent>;
}
