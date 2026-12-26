import {financeEnabled,financeSession} from '../../../../../lib/finance-access';
import {createAdminSupabase} from '../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
const dateOk=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const idOk=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const moneyOk=(s:string)=>/^\d{1,10}(\.\d{1,2})?$/.test(s)&&Number(s)>0&&Number(s)<=9999999999;
export async function POST(req:Request){
 if(!financeEnabled())return Response.json({error:'NOT_FOUND'},{status:404});
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const session=await financeSession('finance.write');if(!session)return Response.json({error:'FORBIDDEN'},{status:403});const {user}=session;
 const limit=await consumeRateLimit('finance-obligation:'+user.id,30,600);
 if(!limit.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,4096).catch(()=>null);
 if(!form)return Response.json({error:'INVALID_REQUEST'},{status:400});
 const requestKey=String(form.get('request_key')??'');if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey))return Response.json({error:'INVALID_REQUEST_KEY'},{status:400});
 const action=String(form.get('action')??''),admin=createAdminSupabase();
 if(action==='create'){
  const direction=String(form.get('direction')??'');
  const name=String(form.get('counterparty')??'').trim(),description=String(form.get('description')??'').trim();
  const amount=String(form.get('amount_total')??''),due=String(form.get('due_date')??'');
  if(!['receivable','payable'].includes(direction)||name.length<2||name.length>140||description.length<3||description.length>240||!moneyOk(amount)||!dateOk(due))return Response.json({error:'INVALID_FORM'},{status:400});
  // Atomic create and mandatory audit: a failed audit rolls back the obligation.
  const {data:obligationId,error}=await admin.rpc('finance_obligation_v2',{p_actor:user.id,p_request:requestKey,p_action:'create',p_payload:{direction,counterparty:name,description,amount:Number(amount),due_date:due}});
  if(error||!obligationId)return Response.json({error:'WRITE_FAILED'},{status:500});
  return Response.redirect(new URL('/internal/finance/planning?updated=1',req.url),303);
 }
 if(action==='payment'){
  const obligation=String(form.get('obligation_id')??''),amount=String(form.get('amount')??'');
  const paidOn=String(form.get('paid_on')??'');
  if(!idOk(obligation)||!idOk(requestKey)||!moneyOk(amount)||!dateOk(paidOn))return Response.json({error:'INVALID_FORM'},{status:400});
  const {error}=await admin.rpc('finance_obligation_v2',{p_actor:user.id,p_request:requestKey,p_action:'payment',p_payload:{obligation_id:obligation,amount:Number(amount),paid_on:paidOn}});
  if(error)return Response.json({error:'PAYMENT_RECORD_REJECTED'},{status:409});
  return Response.redirect(new URL('/internal/finance/planning?updated=1',req.url),303);
 }
 return Response.json({error:'INVALID_ACTION'},{status:400});
}
