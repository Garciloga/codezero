import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {
 HARKAT_ATTACHMENT_BUCKET,HARKAT_FILE_MAX_BYTES,HARKAT_FILES_MAX_COUNT,
 HARKAT_FILES_MAX_TOTAL,validHarkatFileMetadata,matchingFileSignature
} from '../../../../../../lib/harkat/communications-email.mjs';

const location=(id:string,result:string,req:Request)=>
 NextResponse.redirect(new URL('/admin/crm/comunicaciones/'+id+'?result='+result,req.url),303);
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('harkat-file:'+staff.user.id,30,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 // Reject unbounded multipart bodies before parsing; max one 3 MB file per request.
 const len=Number(req.headers.get('content-length'));
 if(!Number.isSafeInteger(len)||len<=0||len>HARKAT_FILE_MAX_BYTES+65536)
  return new Response('File request too large or missing content length',{status:413});
 let form:FormData;
 try{form=await req.formData();}catch{return new Response(null,{status:400});}
 const id=String(form.get('campaign_id')??'');
 const action=String(form.get('action')??'upload');
 if(!isUuid(id)||!['upload','remove'].includes(action))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data:draft,error:err}=await admin.from('harkat_communication_campaigns')
  .select('id,status').eq('id',id).eq('created_by',staff.user.id).maybeSingle();
 if(err||!draft||draft.status!=='draft')return new Response(null,{status:404});
 if(action==='remove'){
  const attachmentId=String(form.get('attachment_id')??'');
  if(!isUuid(attachmentId))return new Response(null,{status:400});
  const {data:row,error}=await admin.from('harkat_communication_attachments')
   .select('id,storage_path').eq('id',attachmentId).eq('campaign_id',id).maybeSingle();
  if(error||!row)return new Response(null,{status:404});
  const rm=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).remove([row.storage_path]);
  if(rm.error)return location(id,'storage_error',req);
  const del=await admin.from('harkat_communication_attachments').delete()
   .eq('id',attachmentId).eq('campaign_id',id);
  return location(id,del.error?'storage_error':'removed',req);
 }
 const file=form.get('file');
 if(!file||typeof file==='string'||typeof file.arrayBuffer!=='function')
  return location(id,'invalid_file',req);
 const placement=String(form.get('placement')??'attachment');
 if(placement!=='attachment'&&placement!=='inline')return location(id,'invalid_file',req);
 const name=file.name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g,'').trim()||'';
 if(!validHarkatFileMetadata({...file,name,size:file.size,type:file.type},placement))
  return location(id,'invalid_file',req);
 const existing=await admin.from('harkat_communication_attachments')
  .select('id,file_size').eq('campaign_id',id).limit(HARKAT_FILES_MAX_COUNT+1);
 if(existing.error||!existing.data)return location(id,'storage_error',req);
 if(existing.data.length>=HARKAT_FILES_MAX_COUNT||
  existing.data.reduce((sum,x)=>sum+x.file_size,0)+file.size>HARKAT_FILES_MAX_TOTAL)
  return location(id,'quota',req);
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes.length!==file.size||!matchingFileSignature(file.type,bytes))
  return location(id,'invalid_file',req);
 const ext=name.split('.').pop()!.toLowerCase();
 const objectPath=id+'/'+crypto.randomUUID()+'.'+ext;
 const cid=placement==='inline'?'img-'+crypto.randomUUID().replace(/-/g,'').slice(0,16):null;
 const storage=admin.storage.from(HARKAT_ATTACHMENT_BUCKET);
 const uploaded=await storage.upload(objectPath,bytes,{contentType:file.type,upsert:false,cacheControl:'0'});
 if(uploaded.error)return location(id,'storage_error',req);
 const inserted=await admin.from('harkat_communication_attachments').insert({
  campaign_id:id,storage_path:objectPath,filename:name,mime_type:file.type,
  file_size:file.size,is_inline:placement==='inline',content_id:cid
 });
 if(inserted.error){await storage.remove([objectPath]);return location(id,'storage_error',req);}
 return location(id,'attached',req);
}
