import 'server-only';

/** Caller supplies an authorized, scoped query and a unique row key. Counts
 * are requested only on the first page; no cache or authorization is inferred.
 * truncated retains the caller's conservative signal at the exact ceiling.
 * checkActive may throw a peer failure to stop future pages, never in-flight IO.
 */
export async function readBoundedOffsetRows<T>(
 fetchPage:(from:number,to:number,first:boolean)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>,
 options:{maximum:number;pageSize:number;key:(row:T)=>unknown;errorCode:string;checkActive?:()=>void},
){
 const {maximum,pageSize,key,errorCode}=options;
 if(!Number.isSafeInteger(maximum)||maximum<1||!Number.isSafeInteger(pageSize)||pageSize<1)throw Error(errorCode);
 const rows:T[]=[],seen=new Set<string>();
 let expected:number|null=null,truncated=false;
 while(true){
  options.checkActive?.();
  const from=rows.length;
  const res=await fetchPage(from,Math.min(from+pageSize,maximum)-1,expected===null);
  if(res.error||!Array.isArray(res.data))throw Error(errorCode);
  if(expected===null){
   if(typeof res.count!=='number'||!Number.isSafeInteger(res.count)||res.count<0)throw Error(errorCode);
   expected=Math.min(res.count,maximum);truncated=res.count>=maximum;
  }
  const batch=res.data;
  if(batch.length>pageSize||rows.length+batch.length>expected||(!batch.length&&rows.length<expected))throw Error(errorCode);
  for(const row of batch){
   const id=key(row);
   if(typeof id!=='string'||!id||seen.has(id))throw Error(errorCode);
   seen.add(id);
  }
  rows.push(...batch);
  if(rows.length===expected)break;
 }
 return {rows,truncated};
}
