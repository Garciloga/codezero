import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {getRemainingHarkatBatchPreview} from '../../../../../../lib/harkat/communications-audience-server';
import {isHarkatMailLanguage,isHarkatCountryCode} from '../../../../../../lib/harkat/communications-geography';
import {isHarkatAudience,isHarkatCategory,type HarkatAudience,type HarkatCategory} from '../../../../../../lib/harkat/communications-audience';
import {HARKAT_ATTACHMENT_BUCKET,HARKAT_FILES_MAX_COUNT,HARKAT_FILES_MAX_TOTAL} from '../../../../../../lib/harkat/communications-email.mjs';

const url=(req:Request,path:string)=>NextResponse.redirect(new URL(path,req.url),303);

/** Clone a reviewed, queued/completed campaign into the next *draft* batch.
 * Retain personal formatting, private attachments and CID references.
 * This never schedules or sends an email.
 */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('harkat-next-batch:'+staff.user.id,8,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,1000);}catch{return new Response(null,{status:413});}
 const sourceId=String(form.get('source_campaign_id')??'');
 if(!isUuid(sourceId))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data:source,error}=await admin.from('harkat_communication_campaigns')
  .select('id,created_by,title,subject,body,audience,category,target_locale,target_country_code,batch_series_id,batch_number,status')
  .eq('id',sourceId).eq('created_by',staff.user.id).maybeSingle();
 if(error||!source||!['queued','completed'].includes(source.status)||
  !isHarkatMailLanguage(source.target_locale)||!isHarkatAudience(source.audience)||
  !isHarkatCategory(source.category)||!isUuid(source.batch_series_id)||
  (source.target_country_code!==null&&!isHarkatCountryCode(source.target_country_code))||
  !Number.isSafeInteger(source.batch_number)||source.batch_number<1||source.batch_number>=100000)
  return new Response(null,{status:404});

 const number=source.batch_number+1;
 const findNext=()=>admin.from('harkat_communication_campaigns').select('id')
  .eq('batch_series_id',source.batch_series_id).eq('batch_number',number)
  .eq('created_by',staff.user.id).maybeSingle();
 const existing=await findNext();
 if(existing.error)return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=unavailable');
 if(existing.data)return url(req,'/admin/crm/comunicaciones/'+existing.data.id);

 // Fail closed when the audience is unavailable or no further recipients remain.
 try{
  const remaining=await getRemainingHarkatBatchPreview(admin,source.audience as HarkatAudience,
   source.category as HarkatCategory,{
    language:source.target_locale,country:source.target_country_code
   },source.batch_series_id,'');
  if(remaining.eligible.length===0)return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=no_next_batch');
 }catch{return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=audience_unavailable');}

 const fileResult=await admin.from('harkat_communication_attachments')
  .select('storage_path,filename,mime_type,file_size,is_inline,content_id')
  .eq('campaign_id',sourceId).order('created_at',{ascending:true}).limit(HARKAT_FILES_MAX_COUNT+1);
 const files=fileResult.data??[];
 if(fileResult.error||files.length>HARKAT_FILES_MAX_COUNT||
  files.reduce((sum,f)=>sum+f.file_size,0)>HARKAT_FILES_MAX_TOTAL)
  return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=unavailable');

 const ids=new Map<string,string>();
 for(const f of files)if(f.is_inline){
  if(!f.content_id)return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=unavailable');
  ids.set(f.content_id,'img-'+crypto.randomUUID().replace(/-/g,'').slice(0,16));
 }
 const markers=[...source.body.matchAll(/\[\[imagen:([a-z0-9-]{1,64})\]\]/g)];
 if(markers.some(m=>!ids.has(m[1])))return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=unavailable');
 const nextBody=source.body.replace(/\[\[imagen:([a-z0-9-]{1,64})\]\]/g,
  (_:string,cid:string)=>'[[imagen:'+ids.get(cid)+']]');
 const suffix=' · lote '+number;
 const title=source.title.replace(/ · lote \d+$/,'').slice(0,160-suffix.length)+suffix;
 const inserted=await admin.from('harkat_communication_campaigns').insert({
  created_by:staff.user.id,audience:source.audience,category:source.category,
  title,subject:source.subject,body:nextBody,target_locale:source.target_locale,
  target_country_code:source.target_country_code,
  batch_series_id:source.batch_series_id,batch_number:number,status:'draft'
 }).select('id').single();
 if(inserted.error||!inserted.data){
  const competing=await findNext();
  if(competing.data)return url(req,'/admin/crm/comunicaciones/'+competing.data.id);
  return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=unavailable');
 }
 const nextId=inserted.data.id;
 const storage=admin.storage.from(HARKAT_ATTACHMENT_BUCKET);
 const copied:string[]=[];
 try{
  for(const f of files){
   const ext=f.storage_path.split('.').pop()?.toLowerCase();
   if(!ext||!/^\w{1,8}$/.test(ext))throw Error('INVALID_ATTACHMENT_EXTENSION');
   const path=nextId+'/'+crypto.randomUUID()+'.'+ext;
   const copy=await storage.copy(f.storage_path,path);
   if(copy.error)throw copy.error;
   copied.push(path);
   const add=await admin.from('harkat_communication_attachments').insert({
    campaign_id:nextId,storage_path:path,filename:f.filename,mime_type:f.mime_type,
    file_size:f.file_size,is_inline:f.is_inline,
    content_id:f.is_inline?ids.get(f.content_id!):null
   });
   if(add.error)throw add.error;
  }
 }catch{
  if(copied.length)await storage.remove(copied);
  await admin.from('harkat_communication_campaigns').delete().eq('id',nextId).eq('created_by',staff.user.id);
  return url(req,'/admin/crm/comunicaciones/'+sourceId+'?result=unavailable');
 }
 return url(req,'/admin/crm/comunicaciones/'+nextId+'?result=next_batch');
}
