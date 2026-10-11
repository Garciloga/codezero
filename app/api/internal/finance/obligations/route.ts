import {createAdminSupabase} from '../../../../../lib/admin';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireInternalPermission} from '../../../../../lib/internal-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
const dateOk=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const idOk=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const moneyOk=(s:string)=>/^\d{1,10}(\.\d{1,2})?$/.test(s)&&Number(s)>0&&Number(s)<=9999999999;
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const {data:{user}}=await getServerUser();if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 try{await requireInternalPermission(user.id,'finance.write')}catch{return Response.json({error:'FORBIDDEN'},{status:403})}
 const limit=await consumeRateLimit('finance-obligation:'+user.id,30,600);
 if(!limit.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,4096).catch(()=>null);
 if(!form)return Response.json({error:'INVALID_REQUEST'},{status:400});
 const action=String(form.get('action')??''),admin=createAdminSupabase();
 if(action==='create'){
  const direction=String(form.get('direction')??'');
  const name=String(form.get('counterparty')??'').trim(),description=String(form.get('description')??'').trim();
  const amount=String(form.get('amount_total')??''),due=String(form.get('due_date')??'');
  if(!['receivable','payable'].includes(direction)||name.length<2||name.length>140||description.length<3||description.length>240||!moneyOk(amount)||!dateOk(due))return Response.json({error:'INVALID_FORM'},{status:400});
  const {data:created,error}=await admin.from('finance_obligations').insert({direction,counterparty:name,description,amount_total:Number(amount),due_date:due,created_by:user.id}).select('id').single();
  if(error||!created)return Response.json({error:'WRITE_FAILED'},{status:500});
  const {error:auditError}=await admin.from('admin_audit_log').insert({actor_user_id:user.id,action:'finance_obligation_created',target_type:'finance_obligation',target_id:created.id,metadata:{direction,amount_total:Number(amount),due_date:due}});
  if(auditError)return Response.json({error:'AUDIT_FAILED_REVIEW_RECORD'},{status:500});
  return Response.redirect(new URL('/internal/finance/planning?updated=1',req.url),303);
 }
 if(action==='payment'){
  const obligation=String(form.get('obligation_id')??''),amount=String(form.get('amount')??'');
  const paidOn=String(form.get('paid_on')??''),requestKey=String(form.get('request_key')??'');
  if(!idOk(obligation)||!idOk(requestKey)||!moneyOk(amount)||!dateOk(paidOn))return Response.json({error:'INVALID_FORM'},{status:400});
  const {error}=await admin.rpc('finance_record_manual_payment',{p_obligation:obligation,p_amount:Number(amount),p_paid_on:paidOn,p_actor:user.id,p_request_key:requestKey});
  if(error)return Response.json({error:'PAYMENT_RECORD_REJECTED'},{status:409});
  return Response.redirect(new URL('/internal/finance/planning?updated=1',req.url),303);
 }
 return Response.json({error:'INVALID_ACTION'},{status:400});
}
