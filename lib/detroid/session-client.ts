import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';

const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
/** Claims must be returned by auth.getClaims(), never decoded request JSON. */
export function detroidSessionIdentity(actorId:string,claims:Record<string,unknown>){
 if(!uuid(actorId)||claims.sub!==actorId||!uuid(claims.session_id)||claims.role!=='authenticated'
  ||typeof claims.exp!=='number'||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000)throw Error('FORBIDDEN');
 return {actorId,sessionId:claims.session_id};
}

const operations=new Set(['detroid_attempt_store','list_detroid_attempts','submit_detroid_case_evidence','read_detroid_case_evidence','read_detroid_case_feedback','read_detroid_comparison_pair','read_detroid_academic_lifecycle','review_detroid_case_evidence']);
/** Every operation rechecks the concrete Auth session inside the same SQL
 * transaction as its read/write. Missing dispatcher fails closed; no fallback. */
export function sessionBoundDetroidClient(client:Pick<SupabaseClient,'rpc'>,identity:{actorId:string;sessionId:string}):Pick<SupabaseClient,'rpc'>{
 if(!uuid(identity.actorId)||!uuid(identity.sessionId))throw Error('FORBIDDEN');
 return {rpc:((operation:string,args:Record<string,unknown>={})=>{
  if(!operations.has(operation)||args.p_actor!==identity.actorId)throw Error('FORBIDDEN');
  return client.rpc('detroid_session_dispatch',{
   p_actor:identity.actorId,p_session:identity.sessionId,p_operation:operation,p_args:args,
  });
 }) as SupabaseClient['rpc']};
}
