/** Harkat: semáforo de intervenciones del propietario.
 * No evalúa el mérito de candidatos ni ejecuta cambios de estado.
 * Reglas reproducibles y deterministas; el reloj es inyectable para QA. */
export type HeadhuntingCase={id:string;status:string;created_at:string};
export type BusinessSignal={tone:'red'|'amber'|'green';reason:string;priority:number};
type Agreement={request_id:string;status:string};
type Invoice={request_id:string;mode:string;state:string};
type Activity={request_id:string;status:string;due_at:string|null};
const active=new Set(['requested','quoted','approved','in_progress','shortlist_ready']);
export function headhuntingSignal(
 c:HeadhuntingCase,agreements:Agreement[],invoices:Invoice[],activities:Activity[],
 presented:number,now=Date.now()
):BusinessSignal{
 const inv=invoices.filter(i=>i.request_id===c.id&&i.mode==='live');
 if(inv.some(i=>['payment_failed','disputed'].includes(i.state)))
  return {tone:'red',reason:'Cobranza fallida o en disputa',priority:3};
 if(active.has(c.status)&&activities.some(a=>a.request_id===c.id&&a.due_at&&Date.parse(a.due_at)<now&&a.status!=='completed'))
  return {tone:'red',reason:'Seguimiento vencido',priority:3};
 if(c.status==='requested'&&now-Date.parse(c.created_at)>86400000)
  return {tone:'red',reason:'Solicitud sin cotizar por más de 24 horas',priority:3};
 if(c.status==='requested')return {tone:'amber',reason:'Nueva solicitud por cotizar',priority:2};
 if(c.status==='quoted')return {tone:'amber',reason:'Esperando aceptación de propuesta',priority:2};
 if(c.status==='approved'&&!agreements.some(a=>a.request_id===c.id&&a.status==='accepted'))
  return {tone:'amber',reason:'Verificar acuerdo de servicio',priority:2};
 if(inv.some(i=>i.state==='open'))return {tone:'amber',reason:'Factura LIVE pendiente de cobro',priority:2};
 if(c.status==='in_progress'&&presented===0)
  return {tone:'amber',reason:'Búsqueda sin candidatos presentados',priority:2};
 return {tone:'green',reason:active.has(c.status)?'Sin alertas detectadas':'Servicio sin seguimiento operativo abierto',priority:1};
}
