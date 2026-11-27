import Link from 'next/link';
import {buttonClass} from '../../../../ui/button';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {
 HARKAT_AUDIENCE_LABELS,HARKAT_CATEGORY_LABELS,type HarkatAudience,type HarkatCategory
} from '../../../../../lib/harkat/communications-audience';
import {
 HARKAT_FROM,HARKAT_REPLY_TO,HARKAT_ATTACHMENT_BUCKET,renderHarkatEmail
} from '../../../../../lib/harkat/communications-email.mjs';
import {
 HARKAT_MAIL_LANGUAGES,HARKAT_MAIL_LANGUAGE_NAMES,
 harkatCountryName,harkatCountryOptions,isHarkatMailLanguage,isHarkatCountryCode
} from '../../../../../lib/harkat/communications-geography';
import HarkatEmailEditor from '../email-editor';
import {harkatSelfTestQaEnvironment} from '../../../../../lib/harkat/communications-test-qa';
import {getRemainingHarkatBatchPreview} from '../../../../../lib/harkat/communications-audience-server';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../../crm-pro.css';
import '../communications.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Editar correo',robots:{index:false,follow:false}};
type Params={params:Promise<{id:string}>;searchParams:Promise<{result?:string}>};
type Attachment={id:string;filename:string;mime_type:string;file_size:number;storage_path:string;is_inline:boolean;content_id:string|null};
type DeliveryRow={id:string;state:string;delivery_state:string;delivered_at:string|null;bounced_at:string|null;complained_at:string|null;accepted_at:string|null;provider_message_id:string|null;last_error_code:string|null;harkat_communication_recipients:{email:string;contact_name:string|null;country_code:string|null;locale:string|null}|{email:string;contact_name:string|null;country_code:string|null;locale:string|null}[]|null};
export default async function HarkatDraft({params,searchParams}:Params){
 const staff=await operationsStaff();
 if(!staff){
  const {data:{user}}=await getServerUser();
  if(!user)redirect('/login?next=/admin/crm/comunicaciones');
  notFound();
 }
 if(staff.profile.role!=='owner'||await supportSession())notFound();
 const {id}=await params;
 const sp=await searchParams;
 if(!isUuid(id))notFound();
 const admin=createAdminSupabase();
 const [draftResult,filesResult]=await Promise.all([
  admin.from('harkat_communication_campaigns').select('id,title,subject,body,audience,category,target_locale,target_country_code,batch_series_id,batch_number,created_by,status,recipient_count,run_after')
   .eq('id',id).eq('created_by',staff.user.id).maybeSingle(),
  admin.from('harkat_communication_attachments').select('id,filename,mime_type,file_size,storage_path,is_inline,content_id')
   .eq('campaign_id',id).order('created_at',{ascending:true}).limit(11)
 ]);
 const d=draftResult.data;
 if(draftResult.error||!d||!['draft','prepared','queued','paused','completed'].includes(d.status))notFound();
 const prepared=d.status==='prepared';
 const frozen=d.status!=='draft';
 let audiencePreview:Awaited<ReturnType<typeof getRemainingHarkatBatchPreview>>|null=null;
 if(!frozen&&isHarkatMailLanguage(d.target_locale))try{
  audiencePreview=await getRemainingHarkatBatchPreview(admin,d.audience as HarkatAudience,d.category as HarkatCategory,{
   language:d.target_locale,
   country:isHarkatCountryCode(d.target_country_code)?d.target_country_code:null
  },d.batch_series_id,id);
 }catch{}
 const files=(filesResult.data??[]) as Attachment[];
 const inline=files.filter(x=>x.is_inline&&x.content_id);
 const signed=await Promise.all(inline.map(async image=>{
  const r=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).createSignedUrl(image.storage_path,600);
  return {content_id:image.content_id!,filename:image.filename,preview_url:r.error?null:r.data?.signedUrl??null};
 }));
 // Render the same safe HTML used by the sending adapter, not a
 // text-only imitation of the email. Browser previews use short-lived
 // signed owner URLs in place of cid: references.
 let mailPreview:string|null=null;
 try{
  const html=renderHarkatEmail({
   body:d.body,category:d.category,
   attachments:files.map(x=>({filename:x.filename,mime_type:x.mime_type,is_inline:x.is_inline,content_id:x.content_id})),
   unsubscribeUrl:['marketing','product_update'].includes(d.category)
    ?'https://garciloga.com/comunicaciones/baja':null
  }).html;
  mailPreview=html.replace(/src="cid:([a-z0-9-]+)"/g,(_full,cid:string)=>{
   const file=signed.find(x=>x.content_id===cid);
   if(!file?.preview_url)return 'alt="Imagen temporalmente no disponible"';
   const url=file.preview_url.replace(/[&<>"']/g,ch=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
   }[ch]??ch));
   return 'src="'+url+'"';
  });
 }catch{}
 const saveResult=sp.result;
 const recipientCount=frozen?await admin.from('harkat_communication_recipients').select('id',{count:'exact',head:true}).eq('campaign_id',id):null;
 const selfTests=await admin.from('harkat_communication_test_sends')
  .select('id,state,delivery_state,provider_message_id,created_at,accepted_at,delivered_at,bounced_at')
  .eq('campaign_id',id).eq('actor_user_id',staff.user.id)
  .order('created_at',{ascending:false}).limit(12);
 const queueEnabled=process.env.HARKAT_BULK_QUEUE_ENABLED==='1';
 const jobs=frozen&&d.status!=='prepared'?await admin.from('harkat_communication_delivery_jobs')
   .select('id,state,delivery_state,delivered_at,bounced_at,complained_at,accepted_at,provider_message_id,last_error_code,harkat_communication_recipients(email,contact_name,country_code,locale)').eq('campaign_id',id).order('created_at',{ascending:true}).limit(41):null;
 // Counts must reflect the entire outbox, not only the first page of results.
 const states=['accepted','queued','retry','suppressed','uncertain','claimed'] as const;
 const stateResults=jobs?await Promise.all(states.map(state=>admin.from('harkat_communication_delivery_jobs')
  .select('id',{count:'exact',head:true}).eq('campaign_id',id).eq('state',state))):[];
 const jobCounts=Object.fromEntries(states.map((state,i)=>[state,stateResults[i]?.count??0])) as Record<string,number>;
 const incompleteJobCounts=stateResults.some(row=>Boolean(row.error));
 const testEnabled=harkatSelfTestQaEnvironment()&&Boolean(process.env.HARKAT_EMAIL_TEST_ENABLED==='1'&&process.env.HARKAT_EMAIL_SEND_MODE==='resend'&&process.env.HARKAT_EMAIL_SENDING_APPROVED==='1'&&process.env.RESEND_API_KEY);
 return <main className="wrap crm-x crm-owner-ui crm-communications">
  <header className="crm-head">
   <div className="gx-heading"><p className="gx-eyebrow">Harkat · Mensaje privado</p><h1>Editar correo</h1>
    <p className="crm-sub">Redacta correos naturales con imágenes y adjuntos. Cada etapa indica si el contenido es borrador, está preparado o tiene un trabajo de entrega programado.</p></div>
   <nav className="crm-links"><Link href="/admin/crm/comunicaciones">Volver al centro</Link></nav>
  </header>
  {saveResult==='pause'&&<p className="crm-card" role="status">Campaña pausada: no se seleccionarán nuevos destinatarios mientras permanezca así.</p>}
  {saveResult==='resume'&&<p className="crm-card" role="status">Campaña reanudada. El motor solo operará si está activado y el destinatario sigue siendo elegible.</p>}
  {saveResult==='pause_failed'&&<p className="crm-card" role="alert">No se pudo modificar la pausa. Revisa los permisos y el estado de la campaña.</p>}
  {saveResult==='queued'&&<p className="crm-card" role="status">Campaña programada en la cola, sin confirmación de envíos. Los envíos reales requieren otra activación independiente.</p>}
  {saveResult==='commercial_preview'&&<p className="crm-card" role="status">Esta es la presentación aprobada con sus imágenes y dossier. No se ha enviado. Vuelve a la ficha del prospecto para pulsar Enviar.</p>}
  {saveResult==='commercial_accepted'&&<p className="crm-card" role="status">El proveedor confirmó la aceptación del correo individual. Consulta la etapa en Harkat; la aceptación aún no confirma entrega ni respuesta.</p>}
  {saveResult==='commercial_existing'&&<p className="crm-card" role="status">Ya existe un envío de esta plantilla para este contacto. Se conserva su estado y no se crea otra copia.</p>}
  {saveResult==='commercial_uncertain'&&<p className="crm-card" role="alert">El resultado del proveedor es incierto. No reenvíes: hay que conciliar el recibo primero.</p>}
  {saveResult==='commercial_queued'&&<p className="crm-card" role="status">Solicitud registrada. Todavía no hay confirmación de envío: revisa los trabajos y la cuota disponible. Se conserva el envío para el ejecutor autorizado.</p>}
  {saveResult==='queue_failed'&&<p className="crm-card" role="alert">No se pudo programar la campaña. Revisa los destinatarios y su estado actual.</p>}
  {saveResult==='invalid_schedule'&&<p className="crm-card" role="alert">La fecha programada no es válida. Utiliza la hora de Ciudad de México.</p>}
  {saveResult==='prepared'&&<p className="crm-card" role="status">Audiencia preparada y congelada. No se ha enviado ningún correo.</p>}
  {saveResult==='reset'&&<p className="crm-card" role="status">Preparación cancelada. El borrador vuelve a estar editable; no se envió ningún correo.</p>}
  {saveResult==='next_batch'&&<p className="crm-card" role="status">Nuevo lote creado como borrador. Conservamos el contenido y los archivos privados; no se ha enviado ningún correo.</p>}
  {saveResult==='no_next_batch'&&<p className="crm-card" role="status">No quedan prospectos elegibles nuevos en esta serie de correos. No se creó otro lote.</p>}
  {saveResult==='none_eligible'&&<p className="crm-card" role="alert">No hay contactos con autorización verificable en este público. No se creó ninguna lista de envío.</p>}
  {saveResult==='eligibility_changed'&&<p className="crm-card" role="alert">Cambió la elegibilidad de algún contacto durante la preparación. No se guardó ninguna lista parcial.</p>}
  {saveResult==='audience_unavailable'&&<p className="crm-card" role="alert">No se pudo obtener toda la cartera. No se permite preparar una lista incompleta.</p>}
  {saveResult==='audience_too_large'&&<p className="crm-card" role="alert">La audiencia supera el máximo técnico de 10,000 registros por operación. Divide la selección en segmentos adicionales para poder prepararla.</p>}
  {saveResult==='updated'&&<p className="crm-card" role="status">Borrador actualizado. No se envió ningún correo.</p>}
  {saveResult==='created'&&<p className="crm-card" role="status">Borrador creado. Puedes añadir archivos e imágenes antes de enviar una prueba.</p>}
  {saveResult==='test_accepted'&&<p className="crm-card" role="status">Resend aceptó el correo de prueba dirigido exclusivamente a tu buzón corporativo. Comprueba la recepción y la apariencia en tu bandeja.</p>}
  {saveResult==='test_uncertain'&&<p className="crm-card" role="alert">No se pudo confirmar el resultado del proveedor. Consulta el historial antes de reintentar para evitar duplicados.</p>}
  {saveResult==='unavailable'&&<p className="crm-card" role="alert">No fue posible actualizar el borrador o la migración aún no está disponible.</p>}
  {saveResult==='attached'&&<p className="crm-card" role="status">Archivo guardado de forma privada. Si es una imagen, pulsa «Insertar» en el editor para mostrarla en el cuerpo.</p>}
  {saveResult==='removed'&&<p className="crm-card" role="status">Archivo eliminado del borrador.</p>}
  {saveResult==='invalid_file'&&<p className="crm-card" role="alert">Archivo inválido: verifica su formato y que no supere 3 MB.</p>}
  {saveResult==='quota'&&<p className="crm-card" role="alert">Se alcanzó el máximo de 10 archivos o 18 MB acumulados.</p>}
  {saveResult==='storage_error'&&<p className="crm-card" role="alert">El almacenamiento no está disponible. Revisa la migración de adjuntos y los permisos.</p>}
  {saveResult==='invalid'&&<p className="crm-card" role="alert">Revisa el contenido y las referencias a imágenes insertadas.</p>}
  <section className="crm-card">
   <h2>Correo y remitente</h2>
   <dl style={{display:'grid',gap:5}}>
    <div><dt className="crm-muted">De</dt><dd>{HARKAT_FROM}</dd></div>
    <div><dt className="crm-muted">Responder a</dt><dd>{HARKAT_REPLY_TO}</dd></div>
    <div><dt className="crm-muted">País</dt><dd>{d.target_country_code?harkatCountryName(d.target_country_code):'Todos los países identificados'}</dd></div>
    <div><dt className="crm-muted">Idioma de este correo</dt><dd>{isHarkatMailLanguage(d.target_locale)?HARKAT_MAIL_LANGUAGE_NAMES[d.target_locale]:'Por definir (no preparar)'}</dd></div>
    <div><dt className="crm-muted">Destinatarios</dt><dd>{HARKAT_AUDIENCE_LABELS[d.audience as HarkatAudience]??d.audience} · {HARKAT_CATEGORY_LABELS[d.category as HarkatCategory]??d.category}</dd></div>
   </dl>
   <p className="crm-muted">Estilo de correo personal, sin banners automáticos, píxeles de seguimiento ni pie promocional. Para campañas comerciales se exigirá un enlace de cancelación de suscripción antes de habilitar envíos.</p>
  </section>
  <section className="crm-card">
   <h2>Mensaje</h2>
   {frozen?<div><p className="crm-muted">El mensaje está bloqueado. Solo una lista preparada, todavía sin encolar, puede devolverse a borrador para editar.</p><p><strong>Asunto:</strong> {d.subject}</p><p style={{whiteSpace:'pre-wrap'}}>{d.body}</p></div>:<form action="/api/admin/crm/comunicaciones" method="post" className="grid">
    <input type="hidden" name="action" value="update"/>
    <input type="hidden" name="campaign_id" value={id}/>
    <label>Nombre interno<input name="title" defaultValue={d.title} required minLength={3} maxLength={160}/></label>
    <label>País para esta campaña
     <select name="target_country_code" defaultValue={d.target_country_code??''}>
      <option value="">Todos los países identificados</option>
      {harkatCountryOptions().map(c=><option key={c.code} value={c.code}>{c.name}</option>)}
     </select>
    </label>
    <label>Idioma del asunto y mensaje
     <select name="target_locale" defaultValue={isHarkatMailLanguage(d.target_locale)?d.target_locale:'es'}>
      {HARKAT_MAIL_LANGUAGES.map(c=><option key={c} value={c}>{HARKAT_MAIL_LANGUAGE_NAMES[c]}</option>)}
     </select>
    </label>
    <p className="crm-muted">Redacta manualmente el mensaje en el idioma indicado. Cambiar este filtro no traduce el contenido existente. El motor solo enviará a contactos del mismo idioma y país verificados.</p>
    <label>Asunto<input name="subject" defaultValue={d.subject} required minLength={3} maxLength={180}/></label>
    <HarkatEmailEditor initial={d.body} inlineImages={signed}/>
    <div><button type="submit" className={buttonClass({})}>Guardar cambios (sin enviar)</button></div>
   </form>}
  </section>
  <section className="crm-card">
   <h2>Vista previa del correo recibido</h2>
   <p className="crm-muted">Así quedará el HTML del mensaje con el formato y las imágenes incrustadas. Los enlaces de baja de mensajes comerciales se personalizan al enviar; aquí no realizan cambios. Esta vista no envía correos.</p>
   {mailPreview?
    <iframe title="Vista previa HTML de correo Harkat" sandbox="" srcDoc={mailPreview}
     loading="lazy" referrerPolicy="no-referrer"
     style={{display:'block',width:'100%',minHeight:320,border:'1px solid var(--crm-line)',background:'#ffffff',borderRadius:12}}/>:
    <p role="alert">No se puede generar la vista previa. Comprueba que todas las imágenes citadas en el mensaje estén adjuntadas.</p>}
  </section>
  <section className="crm-card">
   <h2>Archivos adjuntos e imágenes</h2>
   <p className="crm-muted">Los archivos se guardan en un bucket privado. PDF, imágenes JPG/PNG/GIF/WebP, TXT/CSV y Office DOCX/XLSX/PPTX. Hasta 3 MB por archivo, 10 archivos y 18 MB en total. No se aceptan ejecutables ni archivos con macros.</p>
   {filesResult.error&&<p role="alert">No se pudo consultar el almacenamiento de adjuntos.</p>}
   {!frozen&&<div className="grid grid2">
    <form method="post" action="/api/admin/crm/comunicaciones/adjuntos" encType="multipart/form-data" className="grid">
     <input type="hidden" name="campaign_id" value={id}/><input type="hidden" name="placement" value="attachment"/>
     <label>Agregar archivo adjunto<input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.csv,.docx,.xlsx,.pptx"/></label>
     <button type="submit" className={buttonClass({variant:'secondary'})} disabled={files.length>=10}>Guardar archivo</button>
    </form>
    <form method="post" action="/api/admin/crm/comunicaciones/adjuntos" encType="multipart/form-data" className="grid">
     <input type="hidden" name="campaign_id" value={id}/><input type="hidden" name="placement" value="inline"/>
     <label>Insertar imagen en el cuerpo<input type="file" name="file" required accept=".png,.jpg,.jpeg,.gif,.webp" /></label>
     <button type="submit" className={buttonClass({variant:'secondary'})} disabled={files.length>=10}>Guardar imagen</button>
    </form>
   </div>}
   {files.length>0&&<div style={{overflowX:'auto'}}><table><thead><tr><th>Nombre</th><th>Tipo</th><th>Tamaño</th><th></th></tr></thead><tbody>
    {files.map(x=><tr key={x.id}><td>{x.filename}</td><td>{x.is_inline?'Imagen en el cuerpo':'Adjunto'}</td><td>{Math.round(x.file_size/1024)} KB</td><td>
     {!frozen&&<form method="post" action="/api/admin/crm/comunicaciones/adjuntos">
      <input type="hidden" name="campaign_id" value={id}/><input type="hidden" name="attachment_id" value={x.id}/><button className={buttonClass({variant:'danger'})} name="action" value="remove">Eliminar</button>
     </form>}
    </td></tr>)}
   </tbody></table></div>}
  </section>
  <section className="crm-card">
   <h2>Comprobantes de pruebas a mi correo</h2>
   <p className="crm-muted">Las pruebas se dirigen únicamente a {HARKAT_REPLY_TO}. «Aceptado» confirma el registro en Resend; «entregado» requiere un webhook firmado. Un rebote no significa que se haya abierto el mensaje.</p>
   {selfTests.error?<p role="alert">No está disponible el historial de pruebas. Revisa la migración de comprobantes de prueba.</p>:
    !selfTests.data?.length?<p className="crm-muted">Todavía no hay pruebas enviadas desde este borrador.</p>:
    <div style={{overflowX:'auto'}}><table>
     <thead><tr><th>Fecha</th><th>Envío</th><th>Entrega</th><th>Comprobante</th></tr></thead>
     <tbody>{selfTests.data.map(t=><tr key={t.id}>
      <td>{new Date(t.created_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}</td>
      <td>{t.state==='accepted'?'Aceptado por proveedor':t.state==='uncertain'?'Requiere conciliación':'En proceso'}</td>
      <td>{t.delivery_state==='delivered'?'Entregado':t.delivery_state==='bounced'?'Rebotó':
       t.delivery_state==='complained'?'Queja':t.delivery_state==='failed'?'Falló':
       t.delivery_state==='suppressed'?'Suprimido':t.delivery_state==='delayed'?'Retrasado':
       t.delivery_state==='sent'?'Enviado por proveedor':'Sin evento de entrega todavía'}</td>
      <td><small>{t.provider_message_id??'Pendiente'}</small></td>
     </tr>)}</tbody>
    </table></div>}
  </section>
  <section className="crm-card">
   <h2>Preparar destinatarios · lote {d.batch_number}</h2>
   <p className="crm-muted">Preparar crea una lista congelada, sin enviar ningún mensaje ni consumir créditos de Resend. Revalida datos CRM, archivados, duplicados y permisos comerciales dentro de la base de datos.</p>
   {frozen?
    <>
     <p><strong>{recipientCount?.error?'Conteo no disponible':recipientCount?.count??0}</strong> destinatarios de esta campaña. Estado: <strong>{d.status==='prepared'?'Preparada, sin enviar':d.status==='queued'?'En cola':d.status}</strong>.</p>
     {prepared&&<form action="/api/admin/crm/comunicaciones/preparar" method="post">
      <input type="hidden" name="campaign_id" value={id}/>
      <button className={buttonClass({variant:'secondary'})} name="action" value="reset" type="submit">Cancelar preparación y volver a borrador</button>
     </form>}
    </>:
    <form action="/api/admin/crm/comunicaciones/preparar" method="post">
     <input type="hidden" name="campaign_id" value={id}/>
     <p>Disponibles sin repetir destinatarios de los lotes anteriores ({audiencePreview?.priorBatchRecipients??'sin verificar'} ya reservados en esta serie). Admisibles para el idioma <strong>{isHarkatMailLanguage(d.target_locale)?HARKAT_MAIL_LANGUAGE_NAMES[d.target_locale]:'Sin asignar'}</strong> y país seleccionado, con consentimiento verificado: <strong>{audiencePreview?.eligible.length??'Sin verificar'}</strong>. Puedes seleccionar <strong>toda la audiencia elegible</strong> en una campaña (hasta 10,000 contactos por operación). Si existen más registros, la selección segura se continúa en otra operación.</p>
     <label>Destinatarios para esta campaña
      <select name="recipient_limit" defaultValue="all">
       <option value="all">Todos los elegibles ({audiencePreview?.eligible.length??'por verificar'})</option>
       <option value="100">Hasta 100</option><option value="250">Hasta 250</option>
       <option value="500">Hasta 500</option><option value="1000">Hasta 1,000</option>
       <option value="5000">Hasta 5,000</option><option value="10000">Hasta 10,000</option>
      </select>
     </label>
     <p className="crm-muted">La selección no obliga a enviar mensajes. Se incluyen únicamente contactos válidos, no archivados, sin duplicados y con autorización comercial documentada. El envío real seguirá las cuotas del proveedor.</p>
     <button className={buttonClass({})} name="action" value="prepare" type="submit" disabled={!audiencePreview?.eligible.length}>Preparar lista sin enviar</button>
    </form>}
  </section>
  <section className="crm-card">
   <h2>Programación y seguimiento individual</h2>
   {prepared?<>
    <p className="crm-muted">Puedes programar la audiencia seleccionada sin dividirla manualmente en lotes de 100. Cada correo es individual y se entrega gradualmente, respetando el cupo diario disponible de Resend. Preparar no envía nada.</p>
    {queueEnabled?<form method="post" action="/api/admin/crm/comunicaciones/cola" className="grid">
     <input name="campaign_id" type="hidden" value={id}/>
     <div className="grid grid2">
      <label><input type="radio" name="mode" value="now" defaultChecked/> Iniciar cuando el motor esté habilitado</label>
      <label><input type="radio" name="mode" value="later"/> Programar fecha</label>
     </div>
     <label>Fecha y hora en Ciudad de México<input type="datetime-local" name="scheduled_at"/></label>
     <button className={buttonClass({})} type="submit" name="action" value="queue">Confirmar campaña y programar destinatarios seleccionados</button>
    </form>:<p className="crm-muted" role="status">La programación está desactivada hasta que se habilite expresamente HARKAT_BULK_QUEUE_ENABLED. Preparar listas no envía correos.</p>}
   </>:d.status==='queued'||d.status==='paused'||d.status==='completed'?<>
    <p>Programación: <strong>{d.run_after?new Date(d.run_after).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'No disponible'}</strong></p>
    {incompleteJobCounts&&<p role="alert">No pudimos consultar los totales de salida. Revisa el historial antes de interpretar la campaña.</p>}
    <p><strong>Aceptados por proveedor:</strong> {jobCounts.accepted??0} ·
     <strong> En cola:</strong> {(jobCounts.queued??0)+(jobCounts.retry??0)} ·
     <strong> Excluidos:</strong> {jobCounts.suppressed??0} ·
     <strong> Por conciliar:</strong> {(jobCounts.uncertain??0)+(jobCounts.claimed??0)}</p>
    <p className="crm-muted">Aceptado por Resend no significa entregado. Si hay trabajos por conciliar, no se reenvían automáticamente.</p>
    {['queued','completed'].includes(d.status)&&d.batch_number<100000&&
    <form method="post" action="/api/admin/crm/comunicaciones/siguiente-lote">
     <input type="hidden" name="source_campaign_id" value={id}/>
     <button type="submit" className={buttonClass({variant:'secondary'})}>Crear siguiente segmento de destinatarios</button>
     <p className="crm-muted">Crea un borrador con el mismo mensaje, idioma, país e imágenes/adjuntos privados. Excluye los correos ya reservados en campañas anteriores de la misma serie. No programa ni envía mensajes automáticamente.</p>
    </form>}
   {['queued','paused'].includes(d.status)&&<form method="post" action="/api/admin/crm/comunicaciones/pausar">
     <input type="hidden" name="campaign_id" value={id}/>
     <button className={buttonClass({variant:'secondary'})} name="action" value={d.status==='queued'?'pause':'resume'} type="submit">
      {d.status==='queued'?'Pausar esta campaña':'Reanudar esta campaña'}
     </button>
     <p className="crm-muted">Pausar detiene nuevas selecciones del motor de entrega. No revierte correos ya aceptados ni garantiza cancelar una solicitud que esté en tránsito.</p>
    </form>}
   </>:<p className="crm-muted">Primero prepara una lista de destinatarios verificados.</p>}
  </section>
  {jobs&&<section className="crm-card">
   <h2>Historial individual de destinatarios</h2>
   <p className="crm-muted">Cada contacto recibe su propio correo. «Aceptado» confirma la recepción de la API; «Entregado» procede de un webhook firmado del proveedor. Sin seguimiento de aperturas ni clics.</p>
   {jobs.error?<p role="alert">No se pudo consultar el historial de salida.</p>:
    !(jobs.data??[]).length?<p>Sin trabajos de entrega todavía.</p>:
    <div style={{overflowX:'auto'}}><table>
     <thead><tr><th>Destinatario</th><th>País</th><th>Idioma</th><th>Envío</th><th>Resultado de entrega</th><th>Comprobante</th></tr></thead>
     <tbody>{((jobs.data??[]) as unknown as DeliveryRow[]).slice(0,40).map(j=>{
      const recipient=Array.isArray(j.harkat_communication_recipients)?j.harkat_communication_recipients[0]:j.harkat_communication_recipients;
      return <tr key={j.id}>
       <td>{recipient?.email??'Contacto no disponible'}<small className="crm-muted" style={{display:'block'}}>{recipient?.contact_name??''}</small></td><td>{recipient?.country_code?harkatCountryName(recipient.country_code):'No registrado'}</td><td>{isHarkatMailLanguage(recipient?.locale)?HARKAT_MAIL_LANGUAGE_NAMES[recipient.locale]:'No asignado'}</td>
       <td>{j.state==='accepted'?'Aceptado por Resend':j.state==='queued'||j.state==='retry'?'Pendiente':j.state==='suppressed'?'Excluido':j.state==='claimed'?'Intento en curso':j.state==='uncertain'?'Conciliación requerida':j.state}</td>
       <td><strong>{j.delivery_state==='delivered'?'Entregado':j.delivery_state==='bounced'?'Rebotado':j.delivery_state==='complained'?'Queja de spam':j.delivery_state==='suppressed'?'Suprimido':j.delivery_state==='delayed'?'Retrasado':j.delivery_state==='failed'?'Falló':j.delivery_state==='sent'?'Enviado por proveedor':'Aún sin resultado'}</strong>
       <small className="crm-muted" style={{display:'block'}}>{j.delivered_at?new Date(j.delivered_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):j.bounced_at?new Date(j.bounced_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):j.complained_at?new Date(j.complained_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):j.accepted_at?'Aceptado: '+new Date(j.accepted_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'—'}</small></td>
       <td><small>{j.provider_message_id??j.last_error_code??'—'}</small></td>
      </tr>;
     })}</tbody>
    </table></div>}
   {(recipientCount?.count??0)>40&&<p className="crm-muted">Mostrando los primeros 40 registros de {recipientCount?.count??'—'} destinatarios de la campaña. Los totales superiores se calculan sobre toda la cola.</p>}

  </section>}
  <section className="crm-card">
   <h2>Prueba de entrega corporativa</h2>
   <p className="crm-muted">La prueba se enviará únicamente a <strong>{HARKAT_REPLY_TO}</strong>, desde el mismo remitente. Nunca utilizará destinatarios de Harkat. La aceptación de Resend no equivale a entrega confirmada.</p>
   {testEnabled&&!frozen?
    <form method="post" action="/api/admin/crm/comunicaciones/prueba">
     <input type="hidden" name="action" value="send_test"/>
     <input type="hidden" name="campaign_id" value={id}/>
     <button type="submit" className={buttonClass({})}>Enviar una prueba a mi correo</button>
    </form>:
    <p role="status" className="crm-muted">El envío de prueba sigue desactivado hasta verificar la credencial de servidor y activar expresamente la política de envíos de prueba. Los borradores funcionan independientemente.</p>}
  </section>
 </main>;
}
