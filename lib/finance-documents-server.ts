import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {createAdminSupabase} from './admin';
import {sniffDocument,safeName,type DocumentTarget} from './finance-documents';
const BUCKET='finance-documents';
/** Upload, verify by checksum and register atomically; an unregistered upload is removed. */
export async function storeFinanceDocument(actor:string,request:string,target:DocumentTarget,targetId:string,file:File,admin=createAdminSupabase()){
 const bytes=new Uint8Array(await file.arrayBuffer()),type=sniffDocument(bytes);if(!type)throw Error('UNSUPPORTED_DOCUMENT');
 const sha=createHash('sha256').update(bytes).digest('hex'),id=randomUUID(),path=`${id}/${sha}`;
 const existing=await admin.from('finance_documents').select('id').eq('target_type',target).eq('target_id',targetId).eq('sha256',sha).maybeSingle();
 if(existing.error)throw Error('DOCUMENTS_UNAVAILABLE');if(existing.data)return {id:existing.data.id as string,duplicate:true,bytes,kind:type.kind};
 const uploaded=await admin.storage.from(BUCKET).upload(path,bytes,{contentType:type.mime,upsert:false,cacheControl:'0'});if(uploaded.error)throw Error('UPLOAD_FAILED');
 const verified=await admin.storage.from(BUCKET).download(path);
 if(verified.error||!verified.data||createHash('sha256').update(new Uint8Array(await verified.data.arrayBuffer())).digest('hex')!==sha){await admin.storage.from(BUCKET).remove([path]);throw Error('CHECKSUM_MISMATCH');}
 const registered=await admin.rpc('finance_document_v1',{p_actor:actor,p_request:request,p_action:'register',p_payload:{id,kind:type.kind,mime:type.mime,sha256:sha,bytes:bytes.length,original_name:safeName(file.name),target_type:target,target_id:targetId}});
 if(registered.error){await admin.storage.from(BUCKET).remove([path]);throw Error('REGISTER_REJECTED');}
 return {id:registered.data as string,duplicate:false,bytes,kind:type.kind};
}
/** Short-lived signed link served as a download; never inline, so a PDF or XML cannot run in the app origin. */
export async function signedDocumentUrl(id:string,admin=createAdminSupabase()){
 const row=await admin.from('finance_documents').select('storage_path,original_name').eq('id',id).is('voided_at',null).maybeSingle();
 if(row.error||!row.data)return null;
 const signed=await admin.storage.from(BUCKET).createSignedUrl(row.data.storage_path,60,{download:row.data.original_name});
 return signed.error?null:signed.data.signedUrl;
}
