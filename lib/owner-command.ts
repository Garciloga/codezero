/**
 * Read-only owner KPIs. Forecasts are never booked revenue and ledger totals
 * are not Stripe payouts, bank cash, tax returns or subscription MRR.
 */
export type OwnerDeal = {
  id:string; name:string; stage:string; expected_mxn_cents:number|null;
  next_step:string|null; next_step_at:string|null; updated_at:string;
};
export type OwnerLedgerEntry = {
  kind:'income'|'expense'; amount_net:number|string; status:string;
};
export const OWNER_STAGES=['lead','contacted','demo','proposal','won','lost'] as const;
export const OWNER_STAGE_LABELS:Record<typeof OWNER_STAGES[number],string>={
  lead:'Prospectos',contacted:'Contactados',demo:'Demostraciones',
  proposal:'Propuestas',won:'Ganadas',lost:'Perdidas',
};
const ACTIVE=new Set<string>(['lead','contacted','demo','proposal']);
const STAGE_PROBABILITIES:Record<string,number>={
  lead:0.05,contacted:0.15,demo:0.35,proposal:0.60,
};
const cents=(input:number|string|null|undefined)=>{
  const n=Number(input);
  return input==null||!Number.isFinite(n)?0:Math.max(0,Math.round(n*100));
};
export function summarizeOwnerLedger(entries:OwnerLedgerEntry[]){
  let incomeCents=0,expenseCents=0,entriesCount=0;
  for(const e of entries){
    if(e.status!=='confirmed')continue;
    const amount=cents(e.amount_net);
    if(e.kind==='income')incomeCents+=amount;
    if(e.kind==='expense')expenseCents+=amount;
    if(e.kind==='income'||e.kind==='expense')entriesCount++;
  }
  return {incomeCents,expenseCents,marginCents:incomeCents-expenseCents,entriesCount};
}
export function summarizeOwnerCrm(deals:OwnerDeal[],now=new Date()){
  const byStage=Object.fromEntries(OWNER_STAGES.map(s=>[s,0])) as Record<typeof OWNER_STAGES[number],number>;
  let weightedCents=0,active=0,won=0,lost=0;
  const overdue:OwnerDeal[]=[];
  for(const d of deals){
    if(!(d.stage in byStage))continue;
    const stage=d.stage as typeof OWNER_STAGES[number];
    byStage[stage]++;
    if(stage==='won')won++;
    if(stage==='lost')lost++;
    if(!ACTIVE.has(stage))continue;
    active++;
    const expected=Math.max(0,Math.round(Number(d.expected_mxn_cents)||0));
    weightedCents+=Math.round(expected*STAGE_PROBABILITIES[stage]);
    if(d.next_step_at&&Number.isFinite(Date.parse(d.next_step_at))&&Date.parse(d.next_step_at)<now.getTime())overdue.push(d);
  }
  overdue.sort((a,b)=>Date.parse(a.next_step_at!)-Date.parse(b.next_step_at!));
  const closed=won+lost;
  return {byStage,active,won,lost,weightedCents,overdue,winRate:closed?won/closed:null};
}
export const formatOwnerMxn=(value:number)=>new Intl.NumberFormat('es-MX',{
  style:'currency',currency:'MXN',maximumFractionDigits:0,
}).format(value/100);
