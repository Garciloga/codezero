/** Harkat Customer 360 support summary.
 * Only counts explicitly owner-linked, unambiguous support tickets.
 * Never expose ticket subjects, messages, descriptions, notes, or sensitive attachments. */
export type CustomerSupportTicket = {
 id:number;status:string;priority:string;created_at:string;updated_at:string;
};
export type CustomerSupportSnapshot = {
 total:number;open:number;waiting_user:number;resolved:number;
 urgent_open:number;high_open:number;reopened:number;first_response_pending:number;
 recent:CustomerSupportTicket[];
};
export type SupportHealthStatus='unknown'|'green'|'yellow'|'red';
export type SupportHealth = {status:SupportHealthStatus; reason:string; partial:true};

const valid=(x:unknown)=>typeof x==='number'&&Number.isInteger(x)&&x>=0;
export function evaluateCustomerSupport(s:CustomerSupportSnapshot|null|undefined):SupportHealth{
 const unknown=(reason:string):SupportHealth=>({status:'unknown',reason,partial:true});
 if(!s)return unknown('Soporte sin vinculación verificada o no disponible.');
 const counts=[s.total,s.open,s.waiting_user,s.resolved,s.urgent_open,s.high_open,s.reopened,s.first_response_pending];
 if(counts.some(n=>!valid(n))||s.open>s.total||s.waiting_user>s.open||s.urgent_open>s.open||
    s.high_open>s.open||s.first_response_pending>s.open||s.resolved>s.total)
  return unknown('Las métricas de soporte necesitan revisión.');
 if(s.total===0)return unknown('Sin tickets vinculados manualmente; no se puede calificar la experiencia.');
 if(s.urgent_open>0||s.high_open>=2)return {status:'red',
  reason:'Existen tickets urgentes o múltiples tickets de alta prioridad pendientes.',partial:true};
 if(s.open>0||s.reopened>0)return {status:'yellow',
  reason:'Hay incidencias abiertas o reaperturas que requieren seguimiento.',partial:true};
 return {status:'green',reason:'Los tickets vinculados no tienen incidencias abiertas.',partial:true};
}
