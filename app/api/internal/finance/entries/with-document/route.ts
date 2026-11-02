import {createHash,randomUUID} from 'node:crypto';
import {financeEnabled,financeSession} from '../../../../../../lib/finance-access';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {dateOk,uuidOk} from '../../../../../../lib/finops';
import {computeEntry} from '../../../../../../lib/finance-mx';
import {MAX_DOCUMENT_BYTES,safeName,sniffDocument} from '../../../../../../lib/finance-documents';
import {issuerFromEnv,parseCfdiXml} from '../../../../../../lib/cfdi';

const back=(req:Request,params:Record<string,string>)=>{
 const url=new URL('/internal/finance',req.url);
 for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 if(params.receipt_error){
  const ref=randomUUID().slice(0,8);
  console.warn(JSON.stringify({event:'finance_receipt_upload_rejected',code:params.receipt_error,ref}));
  url.searchParams.set('receipt_ref',ref);
 }
 return Response.redirect(url,303);
};

/**
 * Registers a confirmed expense with a private invoice in one SQL transaction.
 * This is not a payable-invoice import: unpaid bills belong in FinOps until paid.
 */
export async function POST(req:Request){
 if(!financeEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const s=await financeSession('finance.write');if(!s)return new Response(null,{status:403});
 const limit=await consumeRateLimit('finance-receipt:'+s.user.id,20,600);
 if(!limit.allowed)return back(req,{receipt_error:'RATE_LIMITED'});
 const form=await boundedForm(req,MAX_DOCUMENT_BYTES+16000).catch(()=>null);
 if(!form)return back(req,{receipt_error:'INVALID_FORM'});
 const val=(key:string)=>String(form.get(key)??'').trim();
 const request=val('request_key'),date=val('operation_date'),description=val('description'),vat=val('iva_rate');
 const creditable=form.get('iva_creditable')==='1';
 const file=form.get('file');
 if(!uuidOk(request)||!dateOk(date)||description.length<3||description.length>180||
    !['0','0.16'].includes(vat)||form.get('confirmed')!=='1'||
    !(file instanceof File)||file.size<1||file.size>MAX_DOCUMENT_BYTES){
   return back(req,{receipt_error:'INVALID_FORM'});
 }
 const bytes=new Uint8Array(await file.arrayBuffer());
 const detected=sniffDocument(bytes);
 if(!detected)return back(req,{receipt_error:'UNSUPPORTED_DOCUMENT'});
 let amount=val('amount_net');
 try{
  if(detected.kind==='cfdi_xml'){
   let record;
   try{record=parseCfdiXml(new TextDecoder('utf-8',{fatal:true}).decode(bytes),
     {expectedReceiverRfc:issuerFromEnv()?.rfc});}
   catch{return back(req,{receipt_error:'INVALID_CFDI'});}
   // Only simple received MXN invoices can be posted automatically.
   // Discounts, withholding, currency conversion, and review flags require a separate accounting workflow.
   if(record.cfdi_type!=='I'||record.currency!=='MXN'||record.review_reasons.length||
      record.discount_cents!==0||record.withheld_tax_cents!==0||record.subtotal_cents<=0||
      record.transferred_tax_cents!==Math.round(record.subtotal_cents*Number(vat))){
     return back(req,{receipt_error:'CFDI_REVIEW_REQUIRED'});
   }
   if(!amount)amount=(record.subtotal_cents/100).toFixed(2);
   if(!/^\d{1,9}(\.\d{1,2})?$/.test(amount)||
      Math.round(Number(amount)*100)!==record.subtotal_cents){
     return back(req,{receipt_error:'CFDI_TOTAL_MISMATCH'});
   }
  }else if(!amount){
   return back(req,{receipt_error:'AMOUNT_REQUIRED'});
  }
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(amount))return back(req,{receipt_error:'INVALID_AMOUNT'});
  const entry=computeEntry({
   operation_date:date,kind:'expense',description,amount_net:Number(amount),
   iva_rate:Number(vat) as 0|0.16,iva_creditable:creditable,retention_code:'none',
  });
  const hash=createHash('sha256').update(bytes).digest('hex');
  const documentId=randomUUID(),storagePath=documentId+'/'+hash;
  const bucket=s.admin.storage.from('finance-documents');
  const uploaded=await bucket.upload(storagePath,bytes,{contentType:detected.mime,upsert:false,cacheControl:'0'});
  if(uploaded.error)return back(req,{receipt_error:'UPLOAD_FAILED'});
  let keep=false;
  try{
   const checked=await bucket.download(storagePath);
   if(checked.error||!checked.data)throw Error('UPLOAD_FAILED');
   const verified=createHash('sha256').update(new Uint8Array(await checked.data.arrayBuffer())).digest('hex');
   if(verified!==hash)throw Error('UPLOAD_FAILED');
   const {data,error}=await s.admin.rpc('finance_create_receipt_expense_v1',{
    p_actor:s.user.id,p_request:request,p_entry:entry,
    p_document:{id:documentId,sha256:hash,kind:detected.kind,mime:detected.mime,
      bytes:bytes.length,original_name:safeName(file.name)}
   });
   if(error)throw Error(error.message.includes('DUPLICATE_DOCUMENT')?'DUPLICATE_DOCUMENT':'RECORD_REJECTED');
   // A successful RPC is committed, but a visible success requires a read-back of
   // BOTH the confirmed ledger entry and the exact invoice linked to that entry.
   // If a read-back is unavailable we keep the committed upload and ask for review;
   // never tell the owner the transaction failed and encourage a duplicate payment.
   keep=data?.attached===true;
   const entryId=typeof data?.entry_id==='string'&&uuidOk(data.entry_id)?data.entry_id:null;
   const review=()=>{
    const ref=randomUUID().slice(0,8);
    console.warn(JSON.stringify({event:'finance_receipt_readback_unconfirmed',ref}));
    return back(req,{month:date.slice(0,7),receipt:'check',receipt_ref:ref});
   };
   if(!entryId)return review();
   try{
    const [posted,linked]=await Promise.all([
     s.admin.from('finance_entries').select('id,status,kind').eq('id',entryId).maybeSingle(),
     s.admin.from('finance_documents').select('id').eq('target_type','finance_entry')
      .eq('target_id',entryId).eq('sha256',hash).is('voided_at',null).maybeSingle(),
    ]);
    if(posted.error||linked.error||posted.data?.status!=='confirmed'||
       posted.data?.kind!=='expense'||!linked.data?.id)return review();
    return back(req,{month:date.slice(0,7),receipt:'verified',receipt_id:entryId});
   }catch{return review();}
  }catch(e){
   const code=e instanceof Error&&e.message==='DUPLICATE_DOCUMENT'?'DUPLICATE_DOCUMENT':
    e instanceof Error&&e.message==='UPLOAD_FAILED'?'UPLOAD_FAILED':'RECORD_REJECTED';
   return back(req,{receipt_error:code});
  }finally{
   if(!keep)await bucket.remove([storagePath]);
  }
 }catch{
  return back(req,{receipt_error:'INVALID_AMOUNT'});
 }
}
