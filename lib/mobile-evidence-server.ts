import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createAdminSupabase} from './admin';
import {EVIDENCE_RETENTION_DAYS,EXTENSION,MAX_MEDIA_BYTES,MAX_PHOTO_BYTES,MOBILE_EVIDENCE_BUCKET,evidenceMime,type EvidenceKind} from './mobile-evidence';
type Admin=ReturnType<typeof createAdminSupabase>;
const STAGING=/^staging\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
export const stagingPathFor=(user:string)=>`staging/${user}/${randomUUID()}`;
export const ownsStagingPath=(user:string,path:unknown):path is string=>typeof path==='string'&&STAGING.test(path)&&path.split('/')[1]===user;

/** Signed one-time upload straight to private storage: large media never transits the function body. */
export async function prepareUpload(admin:Admin,user:string){
 const path=stagingPathFor(user);
 const {data,error}=await admin.storage.from(MOBILE_EVIDENCE_BUCKET).createSignedUploadUrl(path);
 if(error||!data)throw Error('UPLOAD_UNAVAILABLE');
 return {path,signedUrl:data.signedUrl};
}
async function photoToWebp(bytes:Uint8Array){
 const image=sharp(bytes,{limitInputPixels:24000000,animated:false,failOn:'warning'});
 const meta=await image.metadata();
 if(!['png','jpeg','webp'].includes(meta.format??'')||(meta.pages??1)!==1)throw Error('UNSUPPORTED_FILE');
 // Re-encoding drops EXIF (location, device) and any payload hidden after the image data.
 const out=await image.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:80,effort:5}).toBuffer();
 if(out.length>MAX_PHOTO_BYTES)throw Error('FILE_TOO_LARGE');
 return out;
}
/** Verify the staged object, store the final file and attach it to the person's own submission. */
export async function finalizeUpload(admin:Admin,user:string,input:{path:string;submission:string;kind:EvidenceKind;note:string|null}){
 const bucket=admin.storage.from(MOBILE_EVIDENCE_BUCKET);
 const cleanup=()=>bucket.remove([input.path]).catch(()=>null);
 const dl=await bucket.download(input.path);
 if(dl.error||!dl.data){await cleanup();throw Error('UPLOAD_NOT_FOUND');}
 if(dl.data.size>MAX_MEDIA_BYTES){await cleanup();throw Error('FILE_TOO_LARGE');}
 const raw=new Uint8Array(await dl.data.arrayBuffer());
 const detected=evidenceMime(input.kind,raw);
 if('error' in detected){await cleanup();throw Error(detected.error);}
 let body:Uint8Array;
 try{body=input.kind==='photo'?await photoToWebp(raw):raw;}catch(e){await cleanup();throw e;}
 const finalPath=`${user}/${randomUUID()}.${EXTENSION[detected.mime]}`;
 const up=await bucket.upload(finalPath,body,{contentType:detected.mime,upsert:false});
 await cleanup();
 if(up.error)throw Error('SAVE_FAILED');
 const sha=createHash('sha256').update(body).digest('hex');
 const {data,error}=await admin.rpc('attach_mobile_evidence',{p_user:user,p_submission:input.submission,p_kind:input.kind,p_mime:detected.mime,p_bytes:body.length,p_sha:sha,p_path:finalPath,p_note:input.note,p_retain_days:EVIDENCE_RETENTION_DAYS});
 if(error){await bucket.remove([finalPath]).catch(()=>null);throw Error(['SUBMISSION_NOT_FOUND','ALREADY_REVIEWED','EVIDENCE_LIMIT'].find(k=>error.message?.includes(k))??'SAVE_FAILED');}
 return {id:data as string,mime:detected.mime,bytes:body.length};
}
/** Retention job: expired or withdrawn files leave storage; the row keeps only metadata. */
export async function purgeExpiredEvidence(admin:Admin=createAdminSupabase()){
 const {data,error}=await admin.from('learning_mobile_evidence').select('id,storage_path').or(`retain_until.lt.${new Date().toISOString()},withdrawn_at.not.is.null`).limit(500);
 if(error)throw Error('EVIDENCE_RETENTION_UNAVAILABLE');
 const rows=data??[];if(!rows.length)return {removed:0};
 const rm=await admin.storage.from(MOBILE_EVIDENCE_BUCKET).remove(rows.map(r=>r.storage_path));
 if(rm.error)throw Error('EVIDENCE_RETENTION_UNAVAILABLE');
 const del=await admin.from('learning_mobile_evidence').delete().in('id',rows.map(r=>r.id));
 if(del.error)throw Error('EVIDENCE_RETENTION_UNAVAILABLE');
 return {removed:rows.length};
}
