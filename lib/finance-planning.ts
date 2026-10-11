/** Advisory-only finance forecasting from individually recorded obligations. No invented revenue. */
export type Obligation={
 id:string; direction:'receivable'|'payable'; counterparty:string; description:string;
 amount_total:number; amount_paid:number; due_date:string; state:'open'|'cancelled';
};
export const roundMoney=(x:number)=>Math.round((x+Number.EPSILON)*100)/100;
const asDate=(date:string)=>Date.parse(date+'T00:00:00Z');
export function daysUntil(date:string,today:string){
 return Math.round((asDate(date)-asDate(today))/86400000);
}
export function outstanding(entry:Obligation){
 if(entry.state!=='open')return 0;
 return roundMoney(Math.max(0,entry.amount_total-entry.amount_paid));
}
export function cashPlanning(entries:Obligation[],today:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(asDate(today)))throw new Error('INVALID_DATE');
 const active=entries.filter(e=>e.state==='open');
 const sum=(subset:Obligation[],f:(x:Obligation)=>number)=>roundMoney(subset.reduce((s,x)=>s+f(x),0));
 const rec=active.filter(e=>e.direction==='receivable'),pay=active.filter(e=>e.direction==='payable');
 const overdue=active.filter(e=>daysUntil(e.due_date,today)<0&&outstanding(e)>0);
 const dueSoon=active.filter(e=>daysUntil(e.due_date,today)>=0&&daysUntil(e.due_date,today)<=7&&outstanding(e)>0);
 const horizons=[30,60,90] as const;
 const projections=horizons.map(days=>{
   const due=active.filter(e=>{const diff=daysUntil(e.due_date,today);return diff>=0&&diff<=days;});
   const predictedIn=sum(due.filter(x=>x.direction==='receivable'),outstanding);
   const committedOut=sum(due.filter(x=>x.direction==='payable'),outstanding);
   return {days,predictedIn,committedOut,optimistic:roundMoney(predictedIn-committedOut),
     prudent:roundMoney(predictedIn*.8-committedOut),
     stressed:roundMoney(predictedIn*.6-committedOut)};
 });
 const totalRec=sum(rec,outstanding),totalPay=sum(pay,outstanding);
 const overdueRec=sum(overdue.filter(e=>e.direction==='receivable'),outstanding);
 const overduePay=sum(overdue.filter(e=>e.direction==='payable'),outstanding);
 const totalRecordedReceipts=sum(rec,x=>x.amount_paid),totalRecordedPayments=sum(pay,x=>x.amount_paid);
 const nextReview=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7)),1)).toISOString().slice(0,10);
 let recommendation:{type:'collection'|'liquidity'|'monitor';headline:string;reason:string};
 if(overdueRec>0)recommendation={type:'collection',headline:'Priorizar cobranza',reason:'Hay cuentas por cobrar vencidas. Confirmar cobros y contactar a cada cliente antes de contratar nuevos gastos.'};
 else if(totalPay>totalRec)recommendation={type:'liquidity',headline:'Evaluar costos y calendario',reason:'Los compromisos pendientes superan los cobros futuros registrados. Revisar salidas antes de considerar aumentos de gasto.'};
 else recommendation={type:'monitor',headline:'Observar antes de cambiar precios',reason:'Faltan series de demanda, cancelación y costos por usuario para justificar alzas o rebajas de precios.'};
 return {
  outstandingReceivable:totalRec,outstandingPayable:totalPay,overdueReceivable:overdueRec,overduePayable:overduePay,
  paidReceivables:totalRecordedReceipts,paidPayables:totalRecordedPayments,overdueCount:overdue.length,dueSoonCount:dueSoon.length,
  openCount:active.filter(x=>outstanding(x)>0).length,projections,nextReview,recommendation,
  caution:'Proyecciones únicamente con vencimientos registrados; escenarios de cobro de 100%, 80% y 60%. No incluyen ventas futuras desconocidas, bancos, impuestos reales ni el saldo de caja.'
 };
}
