import 'server-only';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {personalizeCommercialTemplate} from './commercial-template-content.mjs';
import template from '../../assets/harkat-commercial/template.json';
import {legacyEnterprisePromotion} from './commercial-transition-guard.mjs';
import {createAdminSupabase} from '../admin';
import {HARKAT_ATTACHMENT_BUCKET,matchingFileSignature} from './communications-email.mjs';

export const COMMERCIAL_TEMPLATE_VERSION=template.version;
export const COMMERCIAL_TEMPLATE_SUBJECT=template.subject;
export async function loadCommercialTemplate(email?:string){
 const files=await Promise.all(template.files.map(async file=>{
  const bytes=await readFile(join(process.cwd(),'assets/harkat-commercial',file.filename));
  if(bytes.length!==file.file_size||createHash('sha256').update(bytes).digest('hex')!==file.sha256
   ||!matchingFileSignature(file.mime_type,new Uint8Array(bytes)))throw Error('TEMPLATE_FILE_INVALID');
  return {...file,bytes};
 }));
 return email?personalizeCommercialTemplate({...template,files},email):{...template,files};
}
/** Only authenticated owner routes call this; never accepts browser-authored content. */
export async function prepareCommercialTemplate(actor:string,account:string,email:string){
 if(legacyEnterprisePromotion({category:'marketing',subject:template.subject,body:template.body,attachments:template.files}).length)
  throw Error('HARKAT_LEGACY_COMMERCIAL_REVIEW_REQUIRED');
 const source=await loadCommercialTemplate(email);
 const admin=createAdminSupabase();
 const reserved=await admin.rpc('harkat_commercial_template_campaign',{
  p_actor:actor,p_account:account,p_email:email,p_version:source.version,
  p_subject:source.subject,p_body:source.body
 });
 if(reserved.error||typeof reserved.data!=='string')throw Error('TEMPLATE_NOT_ELIGIBLE');
 const id=reserved.data;
 const campaign=await admin.from('harkat_communication_campaigns').select('status').eq('id',id).maybeSingle();
 if(campaign.error||!campaign.data)throw Error('TEMPLATE_UNAVAILABLE');
 if(campaign.data.status!=='draft')return {id,status:campaign.data.status};
 const existing=await admin.from('harkat_communication_attachments')
  .select('filename,mime_type,file_size,content_id,is_inline,storage_path').eq('campaign_id',id);
 if(existing.error)throw Error('TEMPLATE_UNAVAILABLE');
 // Stable paths and a unique SQL constraint make parallel/retried clicks harmless.
 for(const file of source.files){
  const path=id+'/'+file.filename;
  const prior=existing.data?.find(x=>x.storage_path===path);
  if(prior){
   if(prior.file_size!==file.file_size||prior.mime_type!==file.mime_type||prior.content_id!==file.content_id
    ||prior.is_inline!==file.is_inline)throw Error('TEMPLATE_CHANGED');
   const stored=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).download(path);
   if(stored.error||!stored.data||createHash('sha256').update(Buffer.from(await stored.data.arrayBuffer())).digest('hex')!==file.sha256)throw Error('TEMPLATE_CHANGED');
   continue;
  }
  const uploaded=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET)
   .upload(path,file.bytes,{contentType:file.mime_type,upsert:false,cacheControl:'0'});
  // A parallel upload may have won. Check the private bytes before accepting it.
  if(uploaded.error){
   const found=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).download(path);
   if(found.error||!found.data||createHash('sha256').update(Buffer.from(await found.data.arrayBuffer())).digest('hex')!==file.sha256)
    throw Error('TEMPLATE_STORAGE_UNAVAILABLE');
  }
  const inserted=await admin.from('harkat_communication_attachments').upsert({
   campaign_id:id,storage_path:path,filename:file.filename,mime_type:file.mime_type,
   file_size:file.file_size,is_inline:file.is_inline,content_id:file.content_id
  },{onConflict:'campaign_id,storage_path',ignoreDuplicates:true});
  if(inserted.error)throw Error('TEMPLATE_STORAGE_UNAVAILABLE');
 }
 return {id,status:'draft'};
}
export async function queueCommercialTemplate(actor:string,id:string,email:string){
 if(legacyEnterprisePromotion({category:'marketing',subject:template.subject,body:template.body,attachments:template.files}).length)
  throw Error('HARKAT_LEGACY_COMMERCIAL_REVIEW_REQUIRED');
 const source=await loadCommercialTemplate(email);
 const admin=createAdminSupabase();
 const r=await admin.rpc('harkat_finalize_commercial_template',{
  p_actor:actor,p_campaign:id,p_version:template.version,p_subject:source.subject,p_body:source.body,
  p_files:source.files.map(f=>({filename:f.filename,mime_type:f.mime_type,file_size:f.file_size,
   is_inline:f.is_inline,content_id:f.content_id,storage_path:id+'/'+f.filename}))
 });
 if(r.error||r.data!=='queued')throw Error('TEMPLATE_QUEUE_UNAVAILABLE');
 return id;
}
