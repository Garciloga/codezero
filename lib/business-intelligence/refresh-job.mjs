import {timingSafeEqual} from 'node:crypto';

/**
 * Daily BI worker: authenticates the scheduler, then asks the database producer
 * to recompute completed UTC days. The producer is idempotent and serialized per
 * day, so retries and overlapping runs are safe.
 */
export const BI_REFRESH_LOOKBACK_DAYS=2;
const noCache={'Cache-Control':'no-store'};
const DAY=86400000;
const iso=time=>new Date(time).toISOString().slice(0,10);

export function authorizedScheduler(request,secret){
 if(typeof secret!=='string'||secret.length<16)return false;
 const header=request.headers.get('authorization')??'';
 const expected=Buffer.from('Bearer '+secret);
 const received=Buffer.from(header);
 return received.length===expected.length&&timingSafeEqual(received,expected);
}

/** Last completed UTC day first; earlier days only recompute late-arriving flows. */
export function refreshDays(now=new Date(),lookback=BI_REFRESH_LOOKBACK_DAYS){
 const today=Date.parse(iso(now.getTime())+'T00:00:00.000Z');
 return Array.from({length:lookback},(_,i)=>iso(today-(i+1)*DAY));
}

export async function handleBIRefreshRequest(request,{secret,rpc,now=new Date()}){
 if(!authorizedScheduler(request,secret))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:noCache});
 const results=[];
 for(const day of refreshDays(now)){
  const {data,error}=await rpc('bi_refresh_daily_metrics',{p_day:day});
  if(error){
   const code=String(error.message??'').match(/BI_[A-Z_]+/)?.[0]??'BI_REFRESH_FAILED';
   await rpc('bi_record_refresh_failure',{p_day:day,p_error:code});
   results.push({day,status:'failed',error:code});
  }else results.push({day,status:'succeeded',rowsWritten:Number(data)||0});
 }
 const ok=results.every(r=>r.status==='succeeded');
 return Response.json({ok,results},{status:ok?200:500,headers:noCache});
}
