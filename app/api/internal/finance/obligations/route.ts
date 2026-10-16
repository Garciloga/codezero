import {internalCenterEnabled} from '../../../../../lib/internal-feature';
import {createAdminSupabase} from '../../../../../lib/admin';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireInternalPermission} from '../../../../../lib/internal-access';
import {isTrustedFinanceBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {validFinanceFormFields} from '../../../../../lib/finance-form-fields';
import {financeRpcFailure} from '../../../../../lib/finance-rpc-errors';
const dateOk=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const idOk=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const moneyOk=(s:string)=>/^\d{1,10}(\.\d{1,2})?$/.test(s)&&Number(s)>0&&Number(s)<=9999999999;
export async function POST(req:Request){
 if(!internalCenterEnabled())return Response.json({error:'NOT_FOUND'},{status:404});
 if(!isTrustedFinanceBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const {data:{user}}=await getServerUser();if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 try{await requireInternalPermission(user.id,'finance.write')}catch{return Response.json({error:'FORBIDDEN'},{status:403})}
 const limit=await consumeRateLimit('finance-obligation:'+user.id,30,600);
 if(!limit.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,4096).catch(()=>null);
 if(!form)return Response.json({error:'INVALID_REQUEST'},{status:400});
 const action=String(form.get('action')??'');
 if(action!=='create'&&action!=='payment')return Response.json({error:'INVALID_ACTION'},{status:400});
 if(!validFinanceFormFields(form,action))return Response.json({error:'INVALID_REQUEST'},{status:400});
 const admin=createAdminSupabase();
 if(action==='create'){
  const direction=String(form.get('direction')??'');
  const name=String(form.get('counterparty')??'').trim(),description=String(form.get('description')??'').trim();
  const amount=String(form.get('amount_total')??''),due=String(form.get('due_date')??'');
  const requestKey=String(form.get('request_key')??'');
  if(!['receivable','payable'].includes(direction)||name.length<2||name.length>140||description.length<3||description.length>240||!moneyOk(amount)||!dateOk(due)||!idOk(requestKey))return Response.json({error:'INVALID_FORM'},{status:400});
  // Atomic create and mandatory audit: a failed audit rolls back the obligation.
  const {data:obligationId,error}=await admin.rpc('finance_create_manual_obligation',{
    p_direction:direction,p_counterparty:name,p_description:description,
    p_amount_total:Number(amount),p_due_date:due,p_actor:user.id,p_request_key:requestKey
  });
  const failure=financeRpcFailure(error);
  if(failure)return failure;
  if(!obligationId)return Response.json({error:'FINANCE_SERVICE_UNAVAILABLE'},{status:503});
  return Response.redirect(new URL('/internal/finance/planning?updated=1',req.url),303);
 }
 if(action==='payment'){
  const obligation=String(form.get('obligation_id')??''),amount=String(form.get('amount')??'');
  const paidOn=String(form.get('paid_on')??''),requestKey=String(form.get('request_key')??'');
  if(!idOk(obligation)||!idOk(requestKey)||!moneyOk(amount)||!dateOk(paidOn))return Response.json({error:'INVALID_FORM'},{status:400});
  const {error}=await admin.rpc('finance_record_manual_payment',{p_obligation:obligation,p_amount:Number(amount),p_paid_on:paidOn,p_actor:user.id,p_request_key:requestKey});
  const failure=financeRpcFailure(error);
  if(failure)return failure;
  return Response.redirect(new URL('/internal/finance/planning?updated=1',req.url),303);
 }
 return Response.json({error:'INVALID_ACTION'},{status:400});
}
