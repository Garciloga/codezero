'use client';
import {useFormStatus} from 'react-dom';
function Actions(){
 const {pending}=useFormStatus();
 return <div className="crm-links">
  <button className="btn secondary" name="action" value="preview" disabled={pending}>Ver presentación y dossier</button>
  <button className="btn" name="action" value="send" disabled={pending}>{pending?'Procesando…':'Enviar presentación comercial con dossier'}</button>
 </div>;
}
export default function CommercialTemplateForm({accountId,contacts}:{accountId:string;contacts:{email:string|null;full_name:string|null}[]}){
 const emails=[...new Set(contacts.map(c=>c.email?.trim().toLowerCase()).filter((x):x is string=>Boolean(x)))];
 return <form action="/api/admin/crm/comunicaciones/template" method="post" className="crm-form">
  <h3>Presentación comercial</h3>
  <input type="hidden" name="account_id" value={accountId}/>
  <p>Correo aprobado en español, siete imágenes y dossier PDF. Un destinatario por envío. Al confirmar el proveedor, Prospecto pasa a Intentando contactar.</p>
  {emails.length?<><label>Enviar a<select required name="email" defaultValue={emails.length===1?emails[0]:''}>
   <option value="" disabled>Selecciona un contacto</option>
   {emails.map(email=><option key={email} value={email}>{email}</option>)}
  </select></label><Actions/></>:<p role="status">Agrega un correo al contacto antes de enviar.</p>}
  <p className="crm-muted">Requiere consentimiento comercial e idioma registrados. Repetir el clic muestra el envío existente; no envía otra copia. Las respuestas todavía no cambian etapas automáticamente.</p>
 </form>;
}
