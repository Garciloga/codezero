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
/** One server-only RPC response represents exactly one database statement snapshot. */
export async function loadFinanceSnapshot<Row>(
 fetchSnapshot:()=>PromiseLike<{data:unknown;error:unknown}>):Promise<Row[]> {
 const {data,error}=await fetchSnapshot();
 if(error||!Array.isArray(data)||data.some(row=>!row||typeof row!=='object'||Array.isArray(row)))
  throw new Error('FINANCE_SNAPSHOT_UNAVAILABLE');
 if(data.length>MAX_ROWS)throw new Error('FINANCE_REPORT_LIMIT_EXCEEDED');
 return data as Row[];
}
/** Use the operator's Mexican business date, not UTC, around evening and month-end. */
export function mexicoCityDate(now:Date=new Date()):string {
 if(!Number.isFinite(now.getTime()))throw new Error('FINANCE_INVALID_DATE');
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const values=new Map(parts.map(p=>[p.type,p.value]));
 return `${values.get('year')}-${values.get('month')}-${values.get('day')}`;
}
