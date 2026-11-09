import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {
 HARKAT_AUDIENCE_LABELS,HARKAT_CATEGORY_LABELS,type HarkatAudience,type HarkatCategory
} from '../../../../../lib/harkat/communications-audience';
import {
 HARKAT_FROM,HARKAT_REPLY_TO,HARKAT_ATTACHMENT_BUCKET
} from '../../../../../lib/harkat/communications-email.mjs';
import HarkatEmailEditor from '../email-editor';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../../crm-pro.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Editar correo',robots:{index:false,follow:false}};
type Params={params:Promise<{id:string}>;searchParams:Promise<{result?:string}>};
type Attachment={id:string;filename:string;mime_type:string;file_size:number;storage_path:string;is_inline:boolean;content_id:string|null};
export default async function HarkatDraft({params,searchParams}:Params){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const {id}=await params;
 const sp=await searchParams;
 if(!isUuid(id))notFound();
 const admin=createAdminSupabase();
 const [draftResult,filesResult]=await Promise.all([
  admin.from('harkat_communication_campaigns').select('id,title,subject,body,audience,category,created_by,status')
   .eq('id',id).eq('created_by',staff.user.id).maybeSingle(),
  admin.from('harkat_communication_attachments').select('id,filename,mime_type,file_size,storage_path,is_inline,content_id')
   .eq('campaign_id',id).order('created_at',{ascending:true}).limit(11)
 ]);
 const d=draftResult.data;
 if(draftResult.error||!d||d.status!=='draft')notFound();
 const files=(filesResult.data??[]) as Attachment[];
 const inline=files.filter(x=>x.is_inline&&x.content_id);
 const signed=await Promise.all(inline.map(async image=>{
  const r=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).createSignedUrl(image.storage_path,600);
  return {content_id:image.content_id!,filename:image.filename,preview_url:r.error?null:r.data?.signedUrl??null};
 }));
 const saveResult=sp.result;
 const testEnabled=Boolean(process.env.HARKAT_EMAIL_TEST_ENABLED==='1'&&process.env.HARKAT_EMAIL_SEND_MODE==='resend'&&process.env.HARKAT_EMAIL_SENDING_APPROVED==='1'&&process.env.RESEND_API_KEY);
 return <main className="wrap crm-x crm-owner-ui">
  <header className="crm-head">
   <div className="gx-heading"><p className="gx-eyebrow">Harkat · Mensaje privado</p><h1>Editar correo</h1>
    <p className="crm-sub">Redacta un correo tradicional con archivos adjuntos e imágenes en el texto. No se enviará nada mientras este módulo siga en fase de borradores.</p></div>
   <nav className="crm-links"><Link href="/admin/crm/comunicaciones">Volver al centro</Link></nav>
  </header>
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
    <div><dt className="crm-muted">Destinatarios</dt><dd>{HARKAT_AUDIENCE_LABELS[d.audience as HarkatAudience]??d.audience} · {HARKAT_CATEGORY_LABELS[d.category as HarkatCategory]??d.category}</dd></div>
   </dl>
   <p className="crm-muted">Estilo de correo personal, sin banners automáticos, píxeles de seguimiento ni pie promocional. Para campañas comerciales se exigirá un enlace de cancelación de suscripción antes de habilitar envíos.</p>
  </section>
  <section className="crm-card">
   <h2>Mensaje</h2>
   <form action="/api/admin/crm/comunicaciones" method="post" className="grid">
    <input type="hidden" name="action" value="update"/>
    <input type="hidden" name="campaign_id" value={id}/>
    <label>Nombre interno<input name="title" defaultValue={d.title} required minLength={3} maxLength={160}/></label>
    <label>Asunto<input name="subject" defaultValue={d.subject} required minLength={3} maxLength={180}/></label>
    <HarkatEmailEditor initial={d.body} inlineImages={signed}/>
    <div><button type="submit" className="btn">Guardar cambios (sin enviar)</button></div>
   </form>
  </section>
  <section className="crm-card">
   <h2>Archivos adjuntos e imágenes</h2>
   <p className="crm-muted">Los archivos se guardan en un bucket privado. PDF, imágenes JPG/PNG/GIF/WebP, TXT/CSV y Office DOCX/XLSX/PPTX. Hasta 3 MB por archivo, 10 archivos y 18 MB en total. No se aceptan ejecutables ni archivos con macros.</p>
   {filesResult.error&&<p role="alert">No se pudo consultar el almacenamiento de adjuntos.</p>}
   <div className="grid grid2">
    <form method="post" action="/api/admin/crm/comunicaciones/adjuntos" encType="multipart/form-data" className="grid">
     <input type="hidden" name="campaign_id" value={id}/><input type="hidden" name="placement" value="attachment"/>
     <label>Agregar archivo adjunto<input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.csv,.docx,.xlsx,.pptx"/></label>
     <button type="submit" className="btn secondary" disabled={files.length>=10}>Guardar archivo</button>
    </form>
    <form method="post" action="/api/admin/crm/comunicaciones/adjuntos" encType="multipart/form-data" className="grid">
     <input type="hidden" name="campaign_id" value={id}/><input type="hidden" name="placement" value="inline"/>
     <label>Insertar imagen en el cuerpo<input type="file" name="file" required accept=".png,.jpg,.jpeg,.gif,.webp" /></label>
     <button type="submit" className="btn secondary" disabled={files.length>=10}>Guardar imagen</button>
    </form>
   </div>
   {files.length>0&&<div style={{overflowX:'auto'}}><table><thead><tr><th>Nombre</th><th>Tipo</th><th>Tamaño</th><th></th></tr></thead><tbody>
    {files.map(x=><tr key={x.id}><td>{x.filename}</td><td>{x.is_inline?'Imagen en el cuerpo':'Adjunto'}</td><td>{Math.round(x.file_size/1024)} KB</td><td>
     <form method="post" action="/api/admin/crm/comunicaciones/adjuntos">
      <input type="hidden" name="campaign_id" value={id}/><input type="hidden" name="attachment_id" value={x.id}/><button className="btn secondary" name="action" value="remove">Eliminar</button>
     </form>
    </td></tr>)}
   </tbody></table></div>}
  </section>
  <section className="crm-card">
   <h2>Prueba de entrega corporativa</h2>
   <p className="crm-muted">La prueba se enviará únicamente a <strong>{HARKAT_REPLY_TO}</strong>, desde el mismo remitente. Nunca utilizará destinatarios de Harkat. La aceptación de Resend no equivale a entrega confirmada.</p>
   {testEnabled?
    <form method="post" action="/api/admin/crm/comunicaciones/prueba">
     <input type="hidden" name="action" value="send_test"/>
     <input type="hidden" name="campaign_id" value={id}/>
     <button type="submit" className="btn">Enviar una prueba a mi correo</button>
    </form>:
    <p role="status" className="crm-muted">El envío de prueba sigue desactivado hasta verificar la credencial de servidor y activar expresamente la política de envíos de prueba. Los borradores funcionan independientemente.</p>}
  </section>
 </main>;
}
