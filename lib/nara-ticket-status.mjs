// Render only the minimal authenticated ticket fields needed for status tracking.
// Never include subjects, descriptions, company IDs or messages in Nara's client props.
const STATUS_LABELS=Object.freeze({
  open:'Abierto',
  in_progress:'En atención',
  waiting_user:'Esperando tu respuesta',
  resolved:'Resuelto',
  closed:'Cerrado'
});
// Every next step is an explanation, never a promise of response time or an automatic action.
const NEXT_STEPS=Object.freeze({
  open:'Tu solicitud está registrada. Consulta el historial del caso para ver nuevas respuestas.',
  in_progress:'El equipo está atendiendo el caso. Puedes consultar el historial; aún no hay un plazo confirmado.',
  waiting_user:'El equipo espera tu respuesta. Revisa la conversación y responde desde el caso.',
  resolved:'El caso figura como resuelto. Revisa el historial y confirma si tu problema quedó solucionado.',
  closed:'Este caso está cerrado. Puedes revisar el historial o iniciar una nueva consulta si necesitas más ayuda.'
});
const UNKNOWN_STATE_LABEL='Estado no disponible';
const UNKNOWN_NEXT_STEP='No puedo interpretar el estado actual. Abre el caso para consultar el historial.';
export function normalizeNaraTicketStatuses(rows) {
  if(!Array.isArray(rows))return [];
  return rows.slice(0,3).filter(item=>
    item && typeof item==='object' && Number.isSafeInteger(item.id) &&
    item.id>0 && typeof item.status==='string'
  ).map(item=>{
    // Avoid inherited object keys such as "__proto__" and "toString".
    const recognized=Object.hasOwn(STATUS_LABELS,item.status);
    return Object.freeze({
      id:item.id,
      status:recognized?STATUS_LABELS[item.status]:UNKNOWN_STATE_LABEL,
      nextStep:recognized?NEXT_STEPS[item.status]:UNKNOWN_NEXT_STEP,
      needsReply:recognized && item.status==='waiting_user'
    });
  });
}
