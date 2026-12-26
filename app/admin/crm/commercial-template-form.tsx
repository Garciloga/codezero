'use client';
import {useFormStatus} from 'react-dom';
import { Button } from '../../ui/button';
import { Select } from '../../ui/select';
function Actions({disabled=false}:{disabled?:boolean}){
 const {pending}=useFormStatus();
 return <div className="crm-links">
  <Button variant="secondary" type="submit" name="action" value="preview" disabled={pending||disabled}>Ver presentación y dossier</Button>
  <Button type="submit" name="action" value="send" disabled={pending||disabled} loading={pending} loadingText="Procesando…">Enviar presentación comercial con dossier</Button>
 </div>;
}
export default function CommercialTemplateForm({accountId,contacts}:{accountId:string;contacts:{email:string|null;full_name:string|null}[]}){
 const emails=[...new Set(contacts.map(c=>c.email?.trim().toLowerCase()).filter((x):x is string=>Boolean(x)))];
 return <form action="/api/admin/crm/comunicaciones/template" method="post" className="crm-form">
  <h3>Presentación comercial</h3>
  <input type="hidden" name="account_id" value={accountId}/>
  <p>Correo aprobado en español, siete imágenes y dossier PDF. Un destinatario por envío. Al confirmar el proveedor, Prospecto pasa a Intentando contactar.</p>
  {emails.length?<><Select label="Enviar a" name="email" mark="required" placeholder="Selecciona un contacto" defaultValue={emails.length===1?emails[0]:''} options={[{ id: '', label: 'Selecciona un contacto', disabled: true }, ...emails.map(email=>({ id: email, label: email }))]} /><Actions/></>:<><p role="status">Este prospecto no tiene correo. Usa «Enviar al siguiente prospecto» para que el sistema elija otro contacto habilitado.</p><Actions disabled/></>}
  <p className="crm-muted">Requiere consentimiento comercial e idioma registrados. Repetir el clic muestra el envío existente; no envía otra copia. Las respuestas todavía no cambian etapas automáticamente.</p>
 </form>;
}
