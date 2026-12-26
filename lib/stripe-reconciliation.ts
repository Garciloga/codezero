/** Stripe balance reconciliation. Minor units only; nothing here recalculates taxes or creates ledger entries. */
export type BalanceRow={id:string;type:string;reporting_category:string;amount:number;fee:number;net:number;currency:string;created_at:string;available_on:string|null;status:'available'|'pending';source_id:string|null;payout_id:string|null};
export type PayoutRow={id:string;amount:number;currency:string;status:'paid'|'pending'|'in_transit'|'canceled'|'failed';arrival_date:string;automatic:boolean};
type StripeLike={id?:unknown;type?:unknown;reporting_category?:unknown;amount?:unknown;fee?:unknown;net?:unknown;currency?:unknown;created?:unknown;available_on?:unknown;status?:unknown;source?:unknown};
const int=(v:unknown)=>Number.isSafeInteger(v)?v as number:null;
const iso=(s:unknown)=>Number.isSafeInteger(s)&&(s as number)>0?new Date((s as number)*1000).toISOString():null;
export function balanceRow(t:StripeLike,payoutId:string|null=null):BalanceRow|null{
 const amount=int(t.amount),fee=int(t.fee),net=int(t.net),created=iso(t.created);
 if(typeof t.id!=='string'||!/^txn_[A-Za-z0-9]{6,}$/.test(t.id)||amount===null||fee===null||net===null||net!==amount-fee||!created)return null;
 if(typeof t.currency!=='string'||!/^[a-z]{3}$/.test(t.currency)||(t.status!=='available'&&t.status!=='pending'))return null;
 const type=typeof t.type==='string'?t.type.slice(0,60):'',category=typeof t.reporting_category==='string'?t.reporting_category.slice(0,60):type;
 if(type.length<2)return null;
 const source=typeof t.source==='string'?t.source:typeof (t.source as {id?:unknown})?.id==='string'?(t.source as {id:string}).id:null;
 return {id:t.id,type,reporting_category:category,amount,fee,net,currency:t.currency,created_at:created,available_on:iso(t.available_on),status:t.status,source_id:source?.slice(0,80)??null,payout_id:payoutId&&/^po_[A-Za-z0-9]{6,}$/.test(payoutId)?payoutId:null};
}
export function payoutRow(p:{id?:unknown;amount?:unknown;currency?:unknown;status?:unknown;arrival_date?:unknown;automatic?:unknown}):PayoutRow|null{
 const amount=int(p.amount),arrival=iso(p.arrival_date);
 if(typeof p.id!=='string'||!/^po_[A-Za-z0-9]{6,}$/.test(p.id)||amount===null||!arrival||typeof p.currency!=='string'||!/^[a-z]{3}$/.test(p.currency)||!['paid','pending','in_transit','canceled','failed'].includes(String(p.status)))return null;
 return {id:p.id,amount,currency:p.currency,status:p.status as PayoutRow['status'],arrival_date:arrival.slice(0,10),automatic:p.automatic===true};
}
const GROUPS:Record<string,'charges'|'refunds'|'disputes'|'fees'|'payouts'|'other'>={charge:'charges',payment:'charges',refund:'refunds',payment_refund:'refunds',partial_capture_reversal:'refunds',dispute:'disputes',dispute_reversal:'disputes',fee:'fees',stripe_fee:'fees',tax:'fees',payout:'payouts',payout_reversal:'payouts'};
export function groupOf(row:Pick<BalanceRow,'reporting_category'|'type'>){return GROUPS[row.reporting_category]??GROUPS[row.type]??'other';}
/** Per currency: gross, Stripe fees and net for each group. Fees are always shown apart from income. */
export function reconciliationSummary(rows:BalanceRow[],payouts:(PayoutRow&{transactions_net:number|null})[]){
 const currencies=new Map<string,{gross:Record<string,number>;fees:number;net:number;count:number}>();
 for(const r of rows){
  const c=currencies.get(r.currency)??{gross:{charges:0,refunds:0,disputes:0,fees:0,payouts:0,other:0},fees:0,net:0,count:0};
  c.gross[groupOf(r)]+=r.amount;c.fees+=r.fee;if(groupOf(r)!=='payouts')c.net+=r.net;c.count++;currencies.set(r.currency,c);
 }
 const settled=payouts.filter(p=>p.status==='paid');
 const unreconciled=settled.filter(p=>p.transactions_net===null||p.transactions_net!==p.amount).map(p=>({id:p.id,currency:p.currency,amount:p.amount,difference:p.transactions_net===null?null:p.amount-p.transactions_net,arrival_date:p.arrival_date}));
 return {currencies:[...currencies.entries()].map(([currency,v])=>({currency,...v})),payouts:payouts.length,paidPayouts:settled.length,unreconciled,manualPayouts:payouts.filter(p=>!p.automatic).length};
}
/** Sync window in whole UTC days, at most 93 days and never in the future. */
export function syncRange(from:string,to:string,now=new Date()){
 const ok=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 if(!ok(from)||!ok(to))throw Error('INVALID_RANGE');
 const start=new Date(from+'T00:00:00Z'),end=new Date(Math.min(Date.parse(to+'T00:00:00Z')+86400000,now.getTime()));
 if(end<=start||end.getTime()-start.getTime()>93*86400000)throw Error('INVALID_RANGE');
 return {start,end};
}
