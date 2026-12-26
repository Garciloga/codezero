import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {MOBILE_EVIDENCE_BUCKET,isEvidenceKind,mobileEvidenceEnabled,validNote} from '../../../../lib/mobile-evidence';
import {finalizeUpload,ownsStagingPath,prepareUpload} from '../../../../lib/mobile-evidence-server';
export const runtime='nodejs';
const KNOWN=['UPLOAD_NOT_FOUND','FILE_TOO_LARGE','UNSUPPORTED_FILE','EMPTY_FILE','SUBMISSION_NOT_FOUND','ALREADY_REVIEWED','EVIDENCE_LIMIT'];
/**
 * M3/M12 entrega formal. «prepare» firma una subida directa a staging privado; «finalize» verifica el
 * archivo por sus bytes, lo adjunta a una entrega propia aún sin revisión y borra el original.
 */
async function handlePOST(req:Request){
 if(!mobileEvidenceEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-evidence',30);if('error' in r)return r.error;
 const admin=createAdminSupabase(),user=r.session.user.id,b=r.body;
 if(!isUuid(b.submissionId)||!isEvidenceKind(b.kind))return reply({error:'INVALID_REQUEST'},400);
 // The submission must be the person's own (RLS read) before any upload URL is issued.
 const own=await r.session.supabase.from('learning_practice_submissions').select('id').eq('id',b.submissionId).eq('user_id',user).maybeSingle();
 if(own.error)return reply({error:'UNAVAILABLE'},503);if(!own.data)return reply({error:'SUBMISSION_NOT_FOUND'},404);
 if(b.action==='prepare'){
  try{return reply(await prepareUpload(admin,user));}catch{return reply({error:'UPLOAD_UNAVAILABLE'},503);}
 }
 if(b.action==='finalize'){
  if(b.consent!==true)return reply({error:'CONSENT_REQUIRED'},400);
  if(!ownsStagingPath(user,b.path)||!validNote(b.note))return reply({error:'INVALID_REQUEST'},400);
  try{return reply(await finalizeUpload(admin,user,{path:b.path,submission:b.submissionId,kind:b.kind,note:typeof b.note==='string'?b.note:null}));}
  catch(e){const code=KNOWN.find(k=>e instanceof Error&&e.message===k)??'SAVE_FAILED';return reply({error:code},code==='SAVE_FAILED'?503:code==='SUBMISSION_NOT_FOUND'?404:code==='ALREADY_REVIEWED'||code==='EVIDENCE_LIMIT'?409:400);}
 }
 return reply({error:'INVALID_REQUEST'},400);
}
/** Retirar una evidencia propia antes de la revisión humana: el archivo se borra de inmediato. */
async function handleDELETE(req:Request){
 if(!mobileEvidenceEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-evidence',30);if('error' in r)return r.error;
 if(!isUuid(r.body.evidenceId))return reply({error:'INVALID_REQUEST'},400);
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc('withdraw_mobile_evidence',{p_user:r.session.user.id,p_evidence:r.body.evidenceId});
 if(error)return reply({error:error.message?.includes('ALREADY_REVIEWED')?'ALREADY_REVIEWED':error.message?.includes('NOT_FOUND')?'NOT_FOUND':'SAVE_FAILED'},error.message?.includes('NOT_FOUND')?404:409);
 await admin.storage.from(MOBILE_EVIDENCE_BUCKET).remove([data as string]).catch(()=>null);
 return reply({ok:true});
}
export const POST=observeOperation('storage',handlePOST,true);
export const DELETE=observeOperation('storage',handleDELETE,true);
