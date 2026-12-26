import 'server-only';
import {createHash} from 'node:crypto';
import {createAdminSupabase} from './admin';
const BUCKET='private-file-recovery';
const hash=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
async function backupPrivateFilesUnlocked(limit=20){
 const admin=createAdminSupabase(),candidates=await admin.rpc('private_file_backup_candidates',{p_limit:limit});if(candidates.error)throw Error('BACKUP_INVENTORY_UNAVAILABLE');
 let copied=0,changed=0,failed=0;
 for(const file of candidates.data??[]){
  try{
   const source=await admin.storage.from(file.bucket_id).download(file.name);if(source.error||!source.data)throw Error('SOURCE_UNAVAILABLE');
   const bytes=new Uint8Array(await source.data.arrayBuffer());if(!bytes.length||bytes.length>2097152)throw Error('INVALID_SIZE');
   const version=await admin.rpc('private_file_source_version',{p_id:file.id});if(version.error||Date.parse(version.data)!==Date.parse(file.updated_at)){changed++;continue;}
   const sha=hash(bytes),path=`${file.id}/${sha}.webp`;
   const manifest=await admin.from('private_file_recovery').upsert({source_id:file.id,source_bucket:file.bucket_id,source_path:file.name,source_updated_at:file.updated_at,sha256:sha,archive_path:path,bytes:bytes.length,state:'pending'},{onConflict:'source_id,source_updated_at'});if(manifest.error)throw Error('MANIFEST_UNAVAILABLE');
   const uploaded=await admin.storage.from(BUCKET).upload(path,bytes,{contentType:'image/webp',upsert:false,cacheControl:'0'});
   if(uploaded.error){const previous=await admin.storage.from(BUCKET).download(path);if(previous.error||!previous.data||hash(new Uint8Array(await previous.data.arrayBuffer()))!==sha)throw Error('ARCHIVE_UNAVAILABLE');}
   const verified=await admin.storage.from(BUCKET).download(path);if(verified.error||!verified.data||hash(new Uint8Array(await verified.data.arrayBuffer()))!==sha)throw Error('ARCHIVE_CHECKSUM_MISMATCH');
   const committed=await admin.from('private_file_recovery').update({state:'ready'}).eq('source_id',file.id).eq('source_updated_at',file.updated_at);if(committed.error)throw Error('MANIFEST_UNAVAILABLE');copied++;
  }catch{failed++;}
 }
 return {copied,changed,failed};
}
async function restorePrivateFileUnlocked(id:string,actor:string){
 const admin=createAdminSupabase(),row=await admin.from('private_file_recovery').select('*').eq('id',id).eq('state','ready').gt('expires_at',new Date().toISOString()).single();if(row.error||!row.data)throw Error('BACKUP_NOT_FOUND');
 const r=row.data,archive=await admin.storage.from(BUCKET).download(r.archive_path);if(archive.error||!archive.data)throw Error('ARCHIVE_UNAVAILABLE');
 const bytes=new Uint8Array(await archive.data.arrayBuffer());if(bytes.length!==r.bytes||hash(bytes)!==r.sha256)throw Error('CHECKSUM_MISMATCH');
 // Never overwrite a new photo, logo or screenshot while recovering an older object.
 const uploaded=await admin.storage.from(r.source_bucket).upload(r.source_path,bytes,{contentType:'image/webp',upsert:false,cacheControl:'0'});if(uploaded.error)throw Error('RESTORE_REJECTED');
 const verify=await admin.storage.from(r.source_bucket).download(r.source_path);if(verify.error||!verify.data||hash(new Uint8Array(await verify.data.arrayBuffer()))!==r.sha256)throw Error('RESTORE_CHECKSUM_MISMATCH');
 await admin.from('private_file_recovery').update({restored_at:new Date().toISOString()}).eq('id',id);
 await admin.from('admin_audit_log').insert({actor_user_id:actor,action:'private_file_restored',target_type:'private_file_recovery',target_id:id,metadata:{sha256:r.sha256}});
 return {restored:true};
}
export async function collectAbandonedEvidence(limit=20){
 const admin=createAdminSupabase();let removed=0;
 for(let i=0;i<limit;i++){
  const claimed=await admin.rpc('claim_abandoned_ticket_evidence');if(claimed.error)throw Error('EVIDENCE_REGISTRY_UNAVAILABLE');const row=claimed.data?.[0];if(!row)break;
  const cleanup=await admin.storage.from('support-ticket-evidence').remove([row.storage_path]);if(cleanup.error)throw Error('EVIDENCE_CLEANUP_UNAVAILABLE');
  const done=await admin.rpc('finish_abandoned_ticket_evidence',{p_path:row.storage_path,p_lease:row.lease});if(done.error)throw Error('EVIDENCE_RESULT_UNAVAILABLE');removed++;
 }
 return {removed};
}
async function expirePrivateFileBackupsUnlocked(limit=50){
 const admin=createAdminSupabase(),rows=await admin.from('private_file_recovery').select('id,archive_path').lt('expires_at',new Date().toISOString()).limit(limit);if(rows.error)throw Error('BACKUP_RETENTION_UNAVAILABLE');let removed=0;
 for(const row of rows.data??[]){
  // Several revisions can share a content hash: keep any archive still referenced by a live manifest.
  const live=await admin.from('private_file_recovery').select('id',{count:'exact',head:true}).eq('archive_path',row.archive_path).gte('expires_at',new Date().toISOString());if(live.error)throw Error('BACKUP_REFERENCE_UNAVAILABLE');
  if(!live.count){const deleted=await admin.storage.from(BUCKET).remove([row.archive_path]);if(deleted.error)throw Error('BACKUP_CLEANUP_UNAVAILABLE');}
  const deleted=await admin.from('private_file_recovery').delete().eq('id',row.id).lt('expires_at',new Date().toISOString());if(deleted.error)throw Error('MANIFEST_CLEANUP_UNAVAILABLE');removed++;
 }
 return {removed};
}

async function withRecoveryLease<T>(operation:()=>Promise<T>):Promise<T>{
 const admin=createAdminSupabase(),claimed=await admin.rpc('claim_private_file_worker');if(claimed.error||!claimed.data)throw Error('RECOVERY_BUSY');
 try{return await operation()}finally{await admin.rpc('release_private_file_worker',{p_token:claimed.data})}
}
export const backupPrivateFiles=(limit=20)=>withRecoveryLease(()=>backupPrivateFilesUnlocked(limit));
export const restorePrivateFile=(id:string,actor:string)=>withRecoveryLease(()=>restorePrivateFileUnlocked(id,actor));
export const expirePrivateFileBackups=(limit=50)=>withRecoveryLease(()=>expirePrivateFileBackupsUnlocked(limit));
