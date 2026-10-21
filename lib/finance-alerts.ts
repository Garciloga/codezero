/** Finance alert candidates. Keys are deterministic so a daily run never duplicates an alert or an email. */
import {finopsSummary,type FinopsContract} from './finops';
export type AlertKind='finops_renewal'|'obligation_due'|'cfdi_missing'|'cfdi_review'|'stripe_unreconciled';
export type AlertCandidate={key:string;kind:AlertKind;target_id:string;title:string;due_date:string|null;threshold:number|null};
type Obligation={id:string;direction:'receivable'|'payable';counterparty:string;description:string;amount_total:number|string;amount_paid:number|string;due_date:string;state:string};
type PaidInvoice={id:string;provider:string;invoice_reference:string;paid_on:string;has_cfdi:boolean;has_document:boolean};
type Cfdi={id:string;issuer_name:string;fiscal_uuid:string|null;requires_review:boolean;sat_status:string;created_at:string};
type Payout={id:string;amount:number;currency:string;arrival_date:string;status:string;reconciled:boolean};
const WINDOWS=[1,7,14,30];
const days=(from:string,to:string)=>Math.round((Date.parse(to+'T12:00:00Z')-Date.parse(from+'T12:00:00Z'))/86400000);
const threshold=(d:number)=>d<0?0:WINDOWS.find(n=>d<=n)??null;
const clip=(s:string)=>s.length>200?s.slice(0,197)+'…':s;
export function alertCandidates(input:{today:string;contracts:FinopsContract[];obligations:Obligation[];paidInvoices:PaidInvoice[];cfdi:Cfdi[];payouts:Payout[]}){
 const out:AlertCandidate[]=[];const {today}=input;
 for(const a of finopsSummary(input.contracts,today).alerts)
  out.push({key:'renewal:'+a.key,kind:'finops_renewal',target_id:a.contract.id,title:clip(`${a.contract.provider} · ${a.contract.service}: ${a.days<0?`vencido hace ${-a.days} días`:`vence en ${a.days} días`}`),due_date:a.contract.next_due,threshold:a.threshold});
 for(const o of input.obligations){
  if(o.state!=='open'||Number(o.amount_paid)>=Number(o.amount_total))continue;
  const d=days(today,o.due_date),t=threshold(d);if(t===null)continue;
  const verb=o.direction==='payable'?'Pago a':'Cobro a';
  out.push({key:`obligation:${o.id}:${o.due_date}:${t}`,kind:'obligation_due',target_id:o.id,title:clip(`${verb} ${o.counterparty}: ${d<0?`vencido hace ${-d} días`:d===0?'vence hoy':`vence en ${d} días`}`),due_date:o.due_date,threshold:t});
 }
 // A supplier payment without CFDI or receipt cannot support deductibility: remind once three days after payment.
 for(const i of input.paidInvoices)if(!i.has_cfdi&&days(i.paid_on,today)>=3)
  out.push({key:`cfdi-missing:${i.id}`,kind:'cfdi_missing',target_id:i.id,title:clip(`Falta CFDI de ${i.provider} · ${i.invoice_reference}${i.has_document?'':' y su comprobante'}`),due_date:null,threshold:null});
 for(const c of input.cfdi)if(c.requires_review||c.sat_status==='cancelado'||c.sat_status==='no_encontrado')
  out.push({key:`cfdi-review:${c.id}:${c.sat_status}`,kind:'cfdi_review',target_id:c.id,title:clip(`CFDI de ${c.issuer_name} ${c.sat_status==='cancelado'?'cancelado ante SAT':c.sat_status==='no_encontrado'?'no encontrado en SAT':'requiere revisión'}`),due_date:null,threshold:null});
 for(const p of input.payouts)if(p.status==='paid'&&!p.reconciled&&days(p.arrival_date,today)>=2)
  out.push({key:`payout:${p.id}`,kind:'stripe_unreconciled',target_id:p.id,title:clip(`Payout Stripe ${p.id} del ${p.arrival_date} sin conciliar`),due_date:p.arrival_date,threshold:null});
 return out;
}
export function alertEmail(alerts:{title:string;kind:AlertKind}[],appUrl:string){
 const lines=alerts.map(a=>'• '+a.title.replace(/[\r\n]+/g,' '));
 return {subject:`Garciloga Finanzas: ${alerts.length} aviso${alerts.length===1?'':'s'} pendiente${alerts.length===1?'':'s'}`,
  text:`Avisos de Finanzas de Garciloga:\n\n${lines.join('\n')}\n\nRevísalos en ${new URL('/internal/finance/alerts',appUrl)}.\nEste correo no autoriza pagos ni sustituye la revisión contable.`};
}
