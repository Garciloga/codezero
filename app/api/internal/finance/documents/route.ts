import {financeSession} from '../../../../../lib/finance-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {uuidOk} from '../../../../../lib/finops';
import {MAX_DOCUMENT_BYTES,targetOk} from '../../../../../lib/finance-documents';
import {storeFinanceDocument} from '../../../../../lib/finance-documents-server';
const pages={finops_invoice:'/internal/finance/finops',finops_payment:'/internal/finance/finops',finance_entry:'/internal/finance',finance_obligation:'/internal/finance/planning',cfdi:'/internal/finance/cfdi'} as const;
/** Private receipt upload or void. Only content-sniffed PDF, CFDI XML and images are accepted. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const s=await financeSession('finance.write');if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('finance-documents:'+s.user.id,30,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,MAX_DOCUMENT_BYTES+16000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const text=(k:string)=>String(form.get(k)??'').trim(),request=text('request_key'),target=text('target_type'),id=text('target_id');
 if(!uuidOk(request)||!targetOk(target)||!uuidOk(id))return Response.json({error:'INVALID_FORM'},{status:400});
 const page=new URL(pages[target],req.url);
 if(text('action')==='void'){
  if(!uuidOk(text('document_id'))||form.get('confirmed')!=='1')return Response.json({error:'INVALID_FORM'},{status:400});
  const r=await s.admin.rpc('finance_document_v1',{p_actor:s.user.id,p_request:request,p_action:'void',p_payload:{id:text('document_id')}});
  page.searchParams.set(r.error?'error':'saved',r.error?'VOID_REJECTED':'document');return Response.redirect(page,303);
 }
 const file=form.get('file');if(!(file instanceof File)||!file.size||file.size>MAX_DOCUMENT_BYTES)return Response.json({error:'INVALID_FILE'},{status:400});
 try{await storeFinanceDocument(s.user.id,request,target,id,file,s.admin);page.searchParams.set('saved','document');}
 catch(e){
  const code=e instanceof Error&&['UNSUPPORTED_DOCUMENT','REGISTER_REJECTED','DOCUMENTS_UNAVAILABLE','CHECKSUM_MISMATCH','UPLOAD_FAILED'].includes(e.message)?e.message:'UPLOAD_FAILED';
  console.warn(JSON.stringify({event:'finance_document_upload_rejected',code}));
  page.searchParams.set('error',code);
 }
 return Response.redirect(page,303);
}
