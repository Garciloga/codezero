import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {validPracticeProgress} from '../../../../lib/practice-progress';
import {isRevisionConflict,mergeOfflineProgress,mobileSyncEnabled,parseSyncRequest} from '../../../../lib/mobile-sync';
/**
 * M10: aplica una instantánea de práctica guardada sin conexión. Idempotente por mutationId: el mismo
 * envío repetido devuelve el mismo resultado. Si otro dispositivo guardó antes, el servidor conserva sus
 * datos y suma las prácticas marcadas offline (server-first). Nunca toca exámenes ni evidencias.
 */
async function handlePOST(req:Request){
 if(!mobileSyncEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-sync',60,6000);if('error' in r)return r.error;
 const input=parseSyncRequest(r.body);if(!input)return reply({error:'INVALID_REQUEST'},400);
 const admin=createAdminSupabase(),user=r.session.user.id;
 const reserved=await admin.from('mobile_sync_mutations').insert({user_id:user,mutation_id:input.mutationId,kind:input.kind,status:'pending'}).select('status').maybeSingle();
 if(reserved.error){
  if(reserved.error.code!=='23505')return reply({error:'UNAVAILABLE'},503);
  const seen=await admin.from('mobile_sync_mutations').select('status,result_revision').eq('user_id',user).eq('mutation_id',input.mutationId).maybeSingle();
  if(seen.error||!seen.data)return reply({error:'UNAVAILABLE'},503);
  if(seen.data.status==='pending')return reply({error:'IN_PROGRESS'},409);
  if(seen.data.status!=='failed')return reply({status:seen.data.status,revision:seen.data.result_revision,replayed:true});
  await admin.from('mobile_sync_mutations').update({status:'pending'}).eq('user_id',user).eq('mutation_id',input.mutationId).eq('status','failed');
 }
 const finish=async(status:'applied'|'conflict'|'failed',revision:number|null)=>{await admin.from('mobile_sync_mutations').update({status,result_revision:revision}).eq('user_id',user).eq('mutation_id',input.mutationId);};
 // The user's own RLS session performs the write, exactly like the web practice page.
 let saved=await r.session.supabase.rpc('save_private_practice_progress',{p_progress:input.progress,p_revision:input.baseRevision});
 if(saved.error&&isRevisionConflict(saved.error)){
  const current=await r.session.supabase.from('private_practice_progress').select('progress,revision').eq('user_id',user).maybeSingle();
  if(current.error||!current.data||!validPracticeProgress(current.data.progress)){await finish('failed',null);return reply({error:'UNAVAILABLE'},503);}
  const merged=mergeOfflineProgress(current.data.progress,input.progress);
  saved=await r.session.supabase.rpc('save_private_practice_progress',{p_progress:merged,p_revision:current.data.revision});
  if(saved.error){await finish(isRevisionConflict(saved.error)?'conflict':'failed',null);return reply({error:isRevisionConflict(saved.error)?'CONFLICT':'UNAVAILABLE'},isRevisionConflict(saved.error)?409:503);}
  await finish('applied',saved.data as number);
  return reply({status:'merged',revision:saved.data,progress:merged});
 }
 if(saved.error){await finish('failed',null);return reply({error:'UNAVAILABLE'},503);}
 await finish('applied',saved.data as number);
 return reply({status:'applied',revision:saved.data});
}
export const POST=observeOperation('progress',handlePOST,true);
