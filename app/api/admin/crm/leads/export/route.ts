import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {channelLabel,productLabel} from '../../../../../../lib/crm-leads';
import {loadLeadInbox,type InboxFilter} from '../../../../../../lib/crm-leads-server';
import {csvResponse} from '../../../../../../lib/crm-csv';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';

export const runtime='nodejs';
export const dynamic='force-dynamic';
/** Private export of the staff member's own inbox state, including archived requests. */
export async function GET(req:Request){
 const staff=await operationsStaff();
 if(!staff||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('admin-crm-leads-export:'+staff.user.id,15,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 const filter=new URL(req.url).searchParams.get('filtro')??'everything';
 const allowed:InboxFilter[]=['all','pending','read','archived','everything'];
 if(!allowed.includes(filter as InboxFilter))return new Response(null,{status:400});
 try{
  const {items,truncated}=await loadLeadInbox(createAdminSupabase(),staff.user.id,filter as InboxFilter,10000);
  if(truncated)return new Response('Demasiadas solicitudes para exportar en una sola descarga.',{status:413});
  const rows:unknown[][]=[['ID solicitud','ID cuenta Harkat','Fecha','Empresa','Nombre','Correo','Teléfono','Producto','Canal','Origen','Estado','Archivada el','Reintentos','Prospecto creado']];
  for(const r of items)rows.push([r.id,r.account_id,r.created_at,r.company,r.contact_name,r.contact_email,r.contact_phone,
   productLabel(r.product),channelLabel(r.channel),r.origin,r.archived?'Archivada':r.read?'Leída':'Pendiente',
   r.archived_at,r.repeat_count,r.account_created?'Sí':'No']);
  return csvResponse(rows,'garciloga_solicitudes_'+filter+'.csv');
 }catch{return new Response('No se pudo preparar la exportación.',{status:503});}
}
