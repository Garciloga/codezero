/** Load complete financial source data or fail closed; never compute financial totals on a partial page. */
export type FinancePage<Row>={data:Row[]|null;error:unknown};
const PAGE_SIZE=500;
const MAX_ROWS=20000;
export async function loadCompleteFinanceRows<Row>(fetchPage:(from:number,to:number)=>PromiseLike<FinancePage<Row>>):Promise<Row[]> {
 const rows:Row[]=[];
 for(let offset=0;offset<=MAX_ROWS;offset+=PAGE_SIZE){
  const {data,error}=await fetchPage(offset,offset+PAGE_SIZE-1);
  if(error||!Array.isArray(data)||data.length>PAGE_SIZE)throw new Error('FINANCE_REPORT_UNAVAILABLE');
  if(offset+data.length>MAX_ROWS)throw new Error('FINANCE_REPORT_LIMIT_EXCEEDED');
  rows.push(...data);
  if(data.length<PAGE_SIZE)return rows;
 }
 throw new Error('FINANCE_REPORT_LIMIT_EXCEEDED');
}
/** The Supabase RPC is privileged; validate its data before financial aggregation. */
const record=(v:unknown):v is Record<string,unknown> =>
 v!==null && typeof v==='object' && !Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==='string' &&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date=(v:unknown):v is string=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const parsed=new Date(v+'T12:00:00Z');
 return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0,10)===v;
};
const cents=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v) &&
 v>=0 && v<=999999999999.99 && Math.abs(Math.round(v*100)-v*100)<1e-5;

export function isFinanceEntrySnapshotRow(v:unknown):boolean {
 if(!record(v))return false;
 return uuid(v.id) && date(v.operation_date) &&
   (v.kind==='income'||v.kind==='expense') &&
   (v.status==='confirmed'||v.status==='void') &&
   typeof v.description==='string' && v.description.trim().length>=3 &&
   cents(v.amount_net)&&v.amount_net>0 && (v.iva_rate===0||v.iva_rate===0.16) &&
   typeof v.iva_creditable==='boolean' &&
   ['none','professional_general','professional_resico'].includes(String(v.retention_code)) &&
   cents(v.iva_amount)&&cents(v.withheld_isr)&&cents(v.withheld_iva);
}
export function isFinanceObligationSnapshotRow(v:unknown):boolean {
 if(!record(v))return false;
 return uuid(v.id)&&date(v.due_date)&&
  (v.direction==='receivable'||v.direction==='payable') &&
  (v.state==='open'||v.state==='cancelled') &&
  typeof v.counterparty==='string'&&v.counterparty.trim().length>=2 &&
  typeof v.description==='string'&&v.description.trim().length>=3 &&
  cents(v.amount_total)&&v.amount_total>0 &&
  cents(v.amount_paid)&&v.amount_paid<=v.amount_total;
}

/** One server-only RPC response represents exactly one database statement snapshot. */
export async function loadFinanceSnapshot<Row>(
 fetchSnapshot:()=>PromiseLike<{data:unknown;error:unknown}>,
 validateRow:(row:unknown)=>boolean):Promise<Row[]> {
 const {data,error}=await fetchSnapshot();
 if(error||!Array.isArray(data)||data.some(row=>!row||typeof row!=='object'||Array.isArray(row)))
  throw new Error('FINANCE_SNAPSHOT_UNAVAILABLE');
 if(data.length>MAX_ROWS)throw new Error('FINANCE_REPORT_LIMIT_EXCEEDED');
 if(data.some(row=>!validateRow(row)))throw new Error('FINANCE_SNAPSHOT_INVALID_ROW');
 return data as Row[];
}
/** Use the operator's Mexican business date, not UTC, around evening and month-end. */
export function mexicoCityDate(now:Date=new Date()):string {
 if(!Number.isFinite(now.getTime()))throw new Error('FINANCE_INVALID_DATE');
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const values=new Map(parts.map(p=>[p.type,p.value]));
 return `${values.get('year')}-${values.get('month')}-${values.get('day')}`;
}
