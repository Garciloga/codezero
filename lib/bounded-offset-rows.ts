import 'server-only';

/** Caller supplies an authorized, scoped query and a unique row key. Counts
 * are requested only on the first page; no cache or authorization is inferred.
 * truncated retains the caller's conservative signal at the exact ceiling.
 * checkActive may throw a peer failure to stop future pages, never in-flight IO.
 * onPage may aggregate locally or await dependent reads without retaining rows.
 * The next page never starts until that consumer completes.
 */
export async function readBoundedOffsetRows<T>(
 fetchPage:(from:number,to:number,first:boolean)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>,
 options:{maximum:number;pageSize:number;key:(row:T)=>unknown;errorCode:string;checkActive?:()=>void;
  onPage?:(page:readonly T[])=>void|PromiseLike<void>;retainRows?:boolean},
){
 const {maximum,pageSize,key,errorCode}=options;
 if(!Number.isSafeInteger(maximum)||maximum<1||!Number.isSafeInteger(pageSize)||pageSize<1)throw Error(errorCode);
 if(options.retainRows===false&&!options.onPage)throw Error(errorCode);
 const rows:T[]=[],seen=new Set<string>();
 let expected:number|null=null,truncated=false,received=0;
 while(true){
  options.checkActive?.();
  const from=received;
  const res=await fetchPage(from,Math.min(from+pageSize,maximum)-1,expected===null);
  if(res.error||!Array.isArray(res.data))throw Error(errorCode);
  if(expected===null){
   if(typeof res.count!=='number'||!Number.isSafeInteger(res.count)||res.count<0)throw Error(errorCode);
   expected=Math.min(res.count,maximum);truncated=res.count>=maximum;
  }
  const batch=res.data;
  if(batch.length>pageSize||received+batch.length>expected||(!batch.length&&received<expected))throw Error(errorCode);
  for(const row of batch){
   const id=key(row);
   if(typeof id!=='string'||!id||seen.has(id))throw Error(errorCode);
   seen.add(id);
  }
  if(options.onPage)await options.onPage(batch);
  if(options.retainRows!==false)rows.push(...batch);
  received+=batch.length;
  if(received===expected)break;
 }
 return {rows,truncated};
}
