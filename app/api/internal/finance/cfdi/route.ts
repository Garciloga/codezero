import {createHash} from 'node:crypto';
import {financeSession} from '../../../../../lib/finance-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {uuidOk} from '../../../../../lib/finops';
import {parseCfdiXml,buildCfdiDraft,issuerFromEnv,decimalCents,type DraftInput} from '../../../../../lib/cfdi';
import {querySatStatus,pacConfig,stampWithPac} from '../../../../../lib/cfdi-server';
import {storeFinanceDocument} from '../../../../../lib/finance-documents-server';
import {MAX_DOCUMENT_BYTES,sniffDocument} from '../../../../../lib/finance-documents';
const back=(req:Request,q:string)=>Response.redirect(new URL('/internal/finance/cfdi?'+q,req.url),303);
/** CFDI: receive supplier XML, link to a FinOps invoice, verify with SAT, draft and stamp issued invoices. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const s=await financeSession('finance.write');if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('finance-cfdi:'+s.user.id,40,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,MAX_DOCUMENT_BYTES+64000).catch(()=>null);if(!form)return back(req,'error=INVALID_FORM');
 const text=(k:string)=>String(form.get(k)??'').trim(),action=text('action'),request=text('request_key');
 if(!uuidOk(request))return back(req,'error=INVALID_REQUEST_KEY');
 const rpc=(a:string,payload:Record<string,unknown>,key=request)=>s.admin.rpc('finance_cfdi_v1',{p_actor:s.user.id,p_request:key,p_action:a,p_payload:payload});
 if(action==='receive'){
  const file=form.get('xml');if(!(file instanceof File)||!file.size||file.size>MAX_DOCUMENT_BYTES)return back(req,'error=INVALID_FILE');
  const bytes=new Uint8Array(await file.arrayBuffer());if(sniffDocument(bytes)?.kind!=='cfdi_xml')return back(req,'error=NOT_CFDI');
  let record;try{record=parseCfdiXml(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{expectedReceiverRfc:issuerFromEnv()?.rfc});}catch(e){return back(req,'error='+(e instanceof Error?e.message:'INVALID_XML'));}
  const invoice=text('finops_invoice_id');if(invoice&&!uuidOk(invoice))return back(req,'error=INVALID_INVOICE');
  const dup=await s.admin.from('finance_cfdi').select('id').eq('fiscal_uuid',record.fiscal_uuid!).maybeSingle();if(dup.data)return back(req,'error=DUPLICATE_UUID');
  const created=await rpc('receive',{...record,source_reference:invoice||null});if(created.error)return back(req,'error=RECORD_REJECTED');
  const id=created.data as string;
  // Keys derived from the request keep each step idempotent if the browser resubmits.
  try{await storeFinanceDocument(s.user.id,derived(request,1),'cfdi',id,new File([bytes],file.name||'cfdi.xml'),s.admin);}catch{return back(req,'saved=cfdi&warning=DOCUMENT_NOT_STORED');}
  if(invoice){const linked=await rpc('link',{cfdi_id:id,finops_invoice_id:invoice},derived(request,2));if(linked.error)return back(req,'saved=cfdi&warning=LINK_REJECTED');}
  const sat=await querySatStatus({issuer_rfc:record.issuer_rfc,receiver_rfc:record.receiver_rfc,total_cents:record.total_cents,fiscal_uuid:record.fiscal_uuid!});
  await rpc('sat_status',{cfdi_id:id,sat_status:sat},derived(request,3));
  return back(req,'saved=cfdi&sat='+sat);
 }
 if(action==='link'){
  if(!uuidOk(text('cfdi_id'))||!uuidOk(text('finops_invoice_id')))return back(req,'error=INVALID_FORM');
  const r=await rpc('link',{cfdi_id:text('cfdi_id'),finops_invoice_id:text('finops_invoice_id')});return back(req,r.error?'error=LINK_REJECTED':'saved=link');
 }
 if(action==='verify'){
  if(!uuidOk(text('cfdi_id')))return back(req,'error=INVALID_FORM');
  const c=await s.admin.from('finance_cfdi').select('issuer_rfc,receiver_rfc,total_cents,fiscal_uuid').eq('id',text('cfdi_id')).maybeSingle();if(!c.data?.fiscal_uuid)return back(req,'error=CFDI_NOT_FOUND');
  const sat=await querySatStatus({...c.data,total_cents:Number(c.data.total_cents)});const r=await rpc('sat_status',{cfdi_id:text('cfdi_id'),sat_status:sat});
  return back(req,r.error?'error=RECORD_REJECTED':'saved=sat&sat='+sat);
 }
 if(action==='draft'){
  const issuer=issuerFromEnv();if(!issuer)return back(req,'error=ISSUER_NOT_CONFIGURED');
  let draft;try{
   const input:DraftInput={receiver_rfc:text('receiver_rfc'),receiver_name:text('receiver_name'),receiver_regime:text('receiver_regime'),receiver_zip:text('receiver_zip'),cfdi_use:text('cfdi_use'),payment_method:text('payment_method') as 'PUE'|'PPD',payment_form:text('payment_form'),series:text('series')||null,source_reference:text('source_reference')||null,
    concepts:[{product_code:text('product_code'),description:text('description'),quantity:Number(text('quantity')||'1'),unit_price_cents:decimalCents(text('unit_price')),iva_rate:text('iva_rate')==='0'?0:0.16}]};
   if(input.series&&!/^[A-Z0-9]{1,25}$/.test(input.series)||input.source_reference&&input.source_reference.length>200||form.get('confirmed')!=='1')throw Error('INVALID');
   draft=buildCfdiDraft(issuer,input);
   const r=await rpc('draft',{...draft.record,pac_provider:'facturama',source_reference:input.source_reference,items:draft.items});
   return back(req,r.error?'error=RECORD_REJECTED':'saved=draft');
  }catch{return back(req,'error=INVALID_DRAFT');}
 }
 if(action==='stamp'){
  const issuer=issuerFromEnv(),config=pacConfig();if(!issuer||!config)return back(req,'error=PAC_NOT_CONFIGURED');
  const id=text('cfdi_id');if(!uuidOk(id))return back(req,'error=INVALID_FORM');
  const prev=await s.admin.from('finance_cfdi').select('pac_last_error').eq('id',id).maybeSingle();
  if(prev.data?.pac_last_error?.startsWith('UNCERTAIN')&&form.get('verified_not_stamped')!=='1')return back(req,'error=CHECK_PAC_FIRST');
  const mutation=await s.admin.from('finance_mutations_v2').select('payload').eq('kind','cfdi_draft').eq('result',id).maybeSingle();
  if(mutation.error||!mutation.data)return back(req,'error=DRAFT_NOT_FOUND');
  const claim=await s.admin.rpc('finance_cfdi_claim_stamp',{p_actor:s.user.id,p_cfdi:id});if(claim.error||!claim.data)return back(req,'error=STAMP_NOT_AVAILABLE');
  const p=mutation.data.payload as {items:ReturnType<typeof buildCfdiDraft>['items']}&ReturnType<typeof buildCfdiDraft>['record'];
  const result=await stampWithPac(config,issuer,{record:p,items:p.items});
  await s.admin.rpc('finance_cfdi_finish_stamp',{p_actor:s.user.id,p_cfdi:id,p_ok:result.ok,p_fiscal_uuid:result.ok?result.fiscal_uuid:null,p_reference:result.ok?result.reference:null,p_error:result.ok?null:result.error});
  return back(req,result.ok?'saved=stamped':'error=STAMP_FAILED');
 }
 return back(req,'error=INVALID_ACTION');
}
function derived(key:string,n:number){const h=createHash('sha256').update(key+':'+n).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;}
