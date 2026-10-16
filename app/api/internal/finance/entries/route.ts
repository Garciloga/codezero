import {internalCenterEnabled} from '../../../../../lib/internal-feature';
import {createAdminSupabase} from '../../../../../lib/admin';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireInternalPermission} from '../../../../../lib/internal-access';
import {computeEntry,type RetentionCode} from '../../../../../lib/finance-mx';
import {isTrustedFinanceBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {validFinanceFormFields} from '../../../../../lib/finance-form-fields';
import {financeRpcFailure} from '../../../../../lib/finance-rpc-errors';
export async function POST(req:Request){
 if(!internalCenterEnabled())return Response.json({error:'NOT_FOUND'},{status:404});
  if(!isTrustedFinanceBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
  const {data:{user}}=await getServerUser();
  if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
  try{await requireInternalPermission(user.id,'finance.write');}catch{return Response.json({error:'FORBIDDEN'},{status:403});}
  const limit=await consumeRateLimit('finance-entry:'+user.id,30,600);
  if(!limit.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
  const form=await boundedForm(req,4096).catch(()=>null);
  if(!form||!validFinanceFormFields(form,'entry'))return Response.json({error:'INVALID_REQUEST'},{status:400});
  const date=String(form.get('operation_date')??'');
  const desc=String(form.get('description')??'').trim();
  const kind=String(form.get('kind')??'');
  const amount=String(form.get('amount_net')??'');
  const iva=String(form.get('iva_rate')??'');
  const retention=String(form.get('retention_code')??'');
  const creditable=form.get('iva_creditable')==='1';
  const requestKey=String(form.get('request_key')??'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date||desc.length<3||desc.length>180||
    !/^\d{1,9}(\.\d{1,2})?$/.test(amount)||!['income','expense'].includes(kind)||!['0','0.16'].includes(iva)||
    !['none','professional_general','professional_resico'].includes(retention)||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestKey))return Response.json({error:'INVALID_FORM'},{status:400});
  if(kind==='income'&&(creditable||retention!=='none')||kind==='expense'&&iva==='0'&&creditable)return Response.json({error:'INVALID_TAX_TREATMENT'},{status:400});
  let e;
  try{e=computeEntry({operation_date:date,description:desc,kind:kind as 'income'|'expense',
    amount_net:Number(amount),iva_rate:Number(iva) as 0|0.16,iva_creditable:creditable,retention_code:retention as RetentionCode});}
  catch{return Response.json({error:'INVALID_FORM'},{status:400});}
  const admin=createAdminSupabase();
  // One PostgreSQL transaction: an entry must never be committed without its audit record.
  const {data:entryId,error}=await admin.rpc('finance_create_manual_entry',{
    p_operation_date:e.operation_date,p_kind:e.kind,p_description:e.description,
    p_amount_net:e.amount_net,p_iva_rate:e.iva_rate,p_iva_amount:e.iva_amount,
    p_iva_creditable:e.iva_creditable,p_retention_code:e.retention_code,
    p_withheld_isr:e.withheld_isr,p_withheld_iva:e.withheld_iva,p_actor:user.id,
    p_request_key:requestKey
  });
  const failure=financeRpcFailure(error);
  if(failure)return failure;
  if(!entryId)return Response.json({error:'FINANCE_SERVICE_UNAVAILABLE'},{status:503});
  return Response.redirect(new URL('/internal/finance?created=1',req.url),303);
}
