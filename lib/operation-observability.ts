import 'server-only';
import {createAdminSupabase} from './admin';
import {getServerUser} from './supabase-server';
import {operationEvent,observedHandler} from './operation-events.mjs';
/** Allowlisted metadata only: no bodies, cookies, emails, URLs, SQL or raw errors. */
export function observeOperation<T extends [Request,...unknown[]]>(event:string,handler:(...args:T)=>Promise<Response>,authenticated=false){
 return async (...args:T)=>{
  let actor:string|null=null;
  if(authenticated){try{actor=(await getServerUser()).data.user?.id??null;}catch{/* original handler owns auth response */}}
  const org=new URL(args[0].url).pathname.match(/\/(?:teams|company)\/([0-9a-f-]{36})\//i)?.[1]??null;
  return observedHandler(handler,async(status,durationMs)=>{
   const row=operationEvent({event,status,durationMs,actor,tenant:org,environment:process.env.VERCEL_ENV??process.env.CODEZERO_ENVIRONMENT,key:process.env.SUPABASE_SECRET_KEY});
   console.info(JSON.stringify({type:'operation',...row}));
   const {error}=await createAdminSupabase().rpc('record_operation_event',{p_event:row.event,p_status:row.status,p_duration:row.duration_ms,p_actor:row.actor,p_tenant:row.tenant,p_environment:row.environment,p_correlation:row.correlation_id}).abortSignal(AbortSignal.timeout(1500));
   if(error)console.error(JSON.stringify({type:'operation_telemetry_unavailable',correlation_id:row.correlation_id}));
  })(...args);
 };
}

export async function recordOperationEvent(event:string,status:number){
 try{const row=operationEvent({event,status,durationMs:0,environment:process.env.VERCEL_ENV??process.env.CODEZERO_ENVIRONMENT});
 console.info(JSON.stringify({type:'operation',...row}));await createAdminSupabase().rpc('record_operation_event',{p_event:row.event,p_status:row.status,p_duration:0,p_actor:null,p_tenant:null,p_environment:row.environment,p_correlation:row.correlation_id}).abortSignal(AbortSignal.timeout(1500));}catch{/* observability cannot replace the business outcome */}
}
