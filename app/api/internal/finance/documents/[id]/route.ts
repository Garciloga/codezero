import {financeSession} from '../../../../../../lib/finance-access';
import {uuidOk} from '../../../../../../lib/finops';
import {signedDocumentUrl} from '../../../../../../lib/finance-documents-server';
/** Each download is audited and served from a 60-second signed link. */
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!uuidOk(id))return new Response(null,{status:404});
 const s=await financeSession('finance.view');if(!s)return new Response(null,{status:403});
 const url=await signedDocumentUrl(id,s.admin);if(!url)return new Response(null,{status:404});
 const audit=await s.admin.from('admin_audit_log').insert({actor_user_id:s.user.id,action:'finance_document_downloaded',target_type:'finance_document',target_id:id,metadata:{}});
 if(audit.error)return new Response(null,{status:503});
 return new Response(null,{status:303,headers:{Location:url,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
