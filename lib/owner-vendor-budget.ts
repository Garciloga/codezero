/** Supplier budgets in MXN cents; paid FinOps invoices are the only recognized actuals. */
export type BudgetInput={contract_id:string;budget_cents:number|string;version:number};
export type PaidSupplierInvoice={
 contract_id:string;base_cents:number|string;currency:string;fx_mxn:number|string|null;
};
const integer=(n:unknown)=>typeof n==='string'&&/^\d+$/.test(n)?Number(n):typeof n==='number'?n:NaN;
export function budgetAmountCents(value:string):number|null{
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(value))return null;
 const [whole,decimal='']=value.split('.');
 const amount=Number(whole)*100+Number(decimal.padEnd(2,'0'));
 return Number.isSafeInteger(amount)?amount:null;
}
export function summarizeVendorBudgets(budgets:BudgetInput[],paid:PaidSupplierInvoice[]){
 const planned=new Map<string,number>(),actual=new Map<string,number>();
 let unknownFx=0;
 for(const b of budgets){
  const cents=integer(b.budget_cents);
  if(!Number.isSafeInteger(cents)||cents<0)throw Error('INVALID_BUDGET_VALUE');
  planned.set(b.contract_id,cents);
 }
 for(const p of paid){
  const base=integer(p.base_cents);
  if(!Number.isSafeInteger(base)||base<0)throw Error('INVALID_PAID_INVOICE');
  const fx=p.currency==='MXN'?1:p.currency==='USD'?Number(p.fx_mxn):NaN;
  if(!Number.isFinite(fx)||fx<=0){unknownFx++;continue;}
  const cost=Math.round(base*fx);
  if(!Number.isSafeInteger(cost))throw Error('INVALID_PAID_INVOICE');
  actual.set(p.contract_id,(actual.get(p.contract_id)??0)+cost);
 }
 const contractIds=[...new Set([...planned.keys(),...actual.keys()])];
 const rows=contractIds.map(contract_id=>({
  contract_id,budgetCents:planned.get(contract_id)??null,
  paidCents:actual.get(contract_id)??0,
  varianceCents:(planned.get(contract_id)??0)-(actual.get(contract_id)??0),
 }));
 return {rows,unknownFx,missingBudgets:rows.filter(r=>r.budgetCents===null).length,
  totalBudgetCents:rows.reduce((n,r)=>n+(r.budgetCents??0),0),
  totalPaidCents:rows.reduce((n,r)=>n+r.paidCents,0)};
}
