'use client';
import {useFormStatus} from 'react-dom';
function SendNext(){
 const {pending}=useFormStatus();
 return <button className="btn" name="action" value="send_next" disabled={pending}>{pending?'Seleccionando y enviando…':'Enviar al siguiente prospecto'}</button>;
}
export default function CommercialNextForm({requestId,requestDay}:{requestId:string;requestDay:string}){
 return <section className="crm-card" id="envio-comercial">
  <h2>Enviar presentación con dossier</h2>
  <p>Un clic selecciona un prospecto y un contacto con correo, consentimiento e idioma español registrados. Envía la presentación aprobada con siete imágenes y el dossier PDF, uno por clic.</p>
  <form action="/api/admin/crm/comunicaciones/template" method="post">
   <input type="hidden" name="request_id" value={requestId}/>
   <input type="hidden" name="request_day" value={requestDay}/>
   <SendNext/>
  </form>
  <p className="crm-muted">Omite empresas sin contacto, bajas, pausas y destinatarios ya reservados. Si no hay candidatos habilitados, muestra el motivo sin enviar. Las respuestas todavía requieren registrar el seguimiento manualmente.</p>
 </section>;
}
