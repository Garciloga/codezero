// Render only the minimal authenticated ticket fields needed for status tracking.
// Never include subjects, descriptions, company IDs or messages in Nara's client props.
const STATUS_LABELS=Object.freeze({
  open:'Abierto',
  in_progress:'En atención',
  waiting_user:'Esperando tu respuesta',
  resolved:'Resuelto',
  closed:'Cerrado'
});
export function normalizeNaraTicketStatuses(rows) {
  if(!Array.isArray(rows))return [];
  return rows.slice(0,3).filter(item=>
    item && typeof item==='object' && Number.isSafeInteger(item.id) &&
    item.id>0 && typeof item.status==='string'
  ).map(item=>Object.freeze({
    id:item.id,
    status:STATUS_LABELS[item.status]??'Estado no disponible',
    needsReply:item.status==='waiting_user'
  }));
}
