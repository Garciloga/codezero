/** Informative 2026 Mexican tax estimates; not a tax return or substitute for a contador. */
export type RetentionCode='none'|'professional_general'|'professional_resico';
export type FinanceEntryKind='income'|'expense';
export type FinanceEntry={
  operation_date:string;kind:FinanceEntryKind;description:string;amount_net:number;
  iva_rate:0|0.16;iva_creditable:boolean;retention_code:RetentionCode;
  iva_amount:number;withheld_isr:number;withheld_iva:number;status?:'confirmed'|'void';
};
export const MX_TAX_RULES_2026={
  iva_general:0.16,
  isr_corporate_annual:0.30,
  professional_services_isr_withholding:0.10,
  resico_individual_corporate_payer_isr_withholding:0.0125,
  independent_personal_services_iva_withholding_fraction:2/3,
  effective_from:'2026-01-01',
  sources:[
    'https://wwwmatnp.sat.gob.mx/articulo/19848/articulo-1',
    'https://wwwmat.sat.gob.mx/articulo/93578/articulo-9',
    'https://wwwmatnp.sat.gob.mx/articulo/36658/articulo-106',
    'https://wwwmatnp.sat.gob.mx/articulo/59511/articulo-113-j',
    'https://www.sat.gob.mx/cs/Satellite?blobcol=urldata&blobkey=id&blobtable=MungoBlobs&blobwhere=1461172548439&ssbinary=true',
  ]
} as const;
const money=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;
export function computeEntry(input:Pick<FinanceEntry,'operation_date'|'kind'|'description'|'amount_net'|'iva_rate'|'iva_creditable'|'retention_code'>):FinanceEntry {
  const {amount_net:net,iva_rate:rate,kind,retention_code:ret}=input;
  if(!Number.isFinite(net)||net<=0||net>1_000_000_000||Math.abs(Math.round(net*100)-net*100)>1e-6||!(rate===0||rate===0.16)||!['income','expense'].includes(kind)||!['none','professional_general','professional_resico'].includes(ret))throw new Error('INVALID_AMOUNT');
  if(kind==='income'&&(ret!=='none'||input.iva_creditable))throw new Error('INVALID_RETENTION');
  if(ret!=='none'&&kind!=='expense')throw new Error('INVALID_RETENTION');
  const base=BigInt(Math.round(net*100));const fraction=(n:number,d:number)=>Number((base*BigInt(n)+BigInt(d)/BigInt(2))/BigInt(d))/100;
  const iva=rate===0?0:fraction(16,100);
  const isr=ret==='professional_general'?fraction(10,100):ret==='professional_resico'?fraction(125,10000):0;
  const ivaHeld=ret!=='none'?Number((BigInt(Math.round(iva*100))*BigInt(2)+BigInt(1))/BigInt(3))/100:0;
  return {...input,iva_amount:iva,withheld_isr:isr,withheld_iva:ivaHeld};
}
export function financeSummary(entries:FinanceEntry[]){
  const confirmed=entries.filter(x=>x.status!=='void');
  const income=confirmed.filter(x=>x.kind==='income'),expenses=confirmed.filter(x=>x.kind==='expense');
  const sum=(a:FinanceEntry[],fn:(entry:FinanceEntry)=>number)=>money(a.reduce((v,x)=>v+fn(x),0));
  const revenue=sum(income,e=>e.amount_net),costs=sum(expenses,e=>e.amount_net);
  const ivaTransferred=sum(income,e=>e.iva_amount),ivaCreditableCandidate=sum(expenses,e=>e.iva_creditable?e.iva_amount:0);
  const isrWithheldForSuppliers=sum(expenses,e=>e.withheld_isr);
  const ivaWithheldForSuppliers=sum(expenses,e=>e.withheld_iva);
  const grossReceipts=sum(income,e=>e.amount_net+e.iva_amount);
  const cashExpenses=sum(expenses,e=>e.amount_net+e.iva_amount-e.withheld_isr-e.withheld_iva);
  const margin=money(revenue-costs);
  return {revenue,costs,margin,grossReceipts,cashExpenses,
    ivaTransferred,ivaCreditableCandidate,
    ivaBalanceIndicative:money(ivaTransferred-ivaCreditableCandidate),
    isrWithheldForSuppliers,ivaWithheldForSuppliers,
    estimatedCorporateAnnualIsrOnSimplifiedMargin:money(Math.max(0,margin)*0.30),
    entriesCount:confirmed.length};
}
