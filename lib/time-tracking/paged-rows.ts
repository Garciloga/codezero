import "server-only";

export const TIME_TRACKING_PAGE_SIZE=500;
/** Caller supplies an authorized, scoped query. No cache or authorization is
 * inferred here. The cursor must uniquely order rows within that scope. */
export async function readTimeTrackingRows<T>(
 fetchPage:(after:string|null,first:boolean)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>,
 options:{maximum:number;cursor:(row:T)=>unknown;errorCode:string},
){
 const rows:T[]=[];let after:string|null=null,total:number|null=null;
 const failure=()=>({data:null,error:new Error(options.errorCode)});
 while(true){
  const result=await fetchPage(after,total===null);
  if(result.error||!result.data)return result.error?{data:null,error:result.error}:failure();
  if(total===null){
   const count=result.count;
   if(typeof count!=="number"||!Number.isInteger(count)||count<0||count>=options.maximum)return failure();
   total=count;
  }
  const page=result.data,keys=page.map(options.cursor);
  if(rows.length+page.length>total||page.length>TIME_TRACKING_PAGE_SIZE||
    keys.some((key,index)=>typeof key!=="string"||!key||
      (index>0?key<=(keys[index-1] as string):after!==null&&key<=after)))return failure();
  rows.push(...page);
  if(rows.length===total)return {data:rows,error:null};
  if(!page.length)return failure();
  after=keys[keys.length-1] as string;
 }
}
