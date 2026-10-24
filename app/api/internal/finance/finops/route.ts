import {financeSession} from '../../../../../lib/finance-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {parseContract,cents,dateOk,uuidOk} from '../../../../../lib/finops';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const session=await financeSession('finance.write');if(!session)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('finops:'+session.user.id,60,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,12000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const text=(k:string)=>String(form.get(k)??'').trim(),action=text('action'),request=text('request_key');let payload:Record<string,unknown>;
 if(!uuidOk(request))return Response.json({error:'INVALID_REQUEST_KEY'},{status:400});
 try{
  if(action==='contract'){
   payload=parseContract(form);if(text('id')){if(!uuidOk(text('id'))||!/^\d{1,8}$/.test(text('version')))throw Error('INVALID_VERSION');payload={...payload,id:text('id'),version:Number(text('version'))};}
  }else if(action==='invoice'){
   const fx=Number(text('fx_mxn'));if(!uuidOk(text('contract_id'))||!dateOk(text('due_date'))||text('invoice_reference').length<2||text('invoice_reference').length>140||text('evidence_reference').length<3||text('evidence_reference').length>500||!['0','0.16'].includes(text('iva_rate'))||!/^\d{1,3}(\.\d{1,6})?$/.test(text('fx_mxn'))||fx<=0||fx>1000||form.get('confirmed')!=='1')throw Error('INVALID_INVOICE');
   const base=cents(text('amount'));if(!base)throw Error('INVALID_AMOUNT');payload={contract_id:text('contract_id'),invoice_reference:text('invoice_reference'),base_cents:base,iva_rate:Number(text('iva_rate')),fx_mxn:fx,due_date:text('due_date'),evidence_reference:text('evidence_reference'),confirmed:true};
  }else if(action==='payment'){
   if(!uuidOk(text('invoice_id'))||!dateOk(text('paid_on'))||text('evidence_reference').length<3||text('evidence_reference').length>500||form.get('confirmed')!=='1')throw Error('INVALID_PAYMENT');
   payload={invoice_id:text('invoice_id'),paid_on:text('paid_on'),evidence_reference:text('evidence_reference'),confirmed:true};
  }else throw Error('INVALID_ACTION');
 }catch{return Response.json({error:'INVALID_FORM'},{status:400});}
 const {error}=await session.admin.rpc('finops_mutate_v1',{p_actor:session.user.id,p_request:request,p_action:action,p_payload:payload});
 if(error)return Response.json({error:'RECORD_REJECTED',message:'Revisa el registro y vuelve a cargar la página. Puede haber cambiado, estar pagado o repetido.'},{status:409});
 return Response.redirect(new URL('/internal/finance/finops?saved=1',req.url),303);
}
