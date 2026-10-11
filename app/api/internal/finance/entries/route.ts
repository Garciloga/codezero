import {createAdminSupabase} from '../../../../../lib/admin';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireInternalPermission} from '../../../../../lib/internal-access';
import {computeEntry,type RetentionCode} from '../../../../../lib/finance-mx';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
export async function POST(req:Request){
  if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
  const {data:{user}}=await getServerUser();
  if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
  try{await requireInternalPermission(user.id,'finance.write');}catch{return Response.json({error:'FORBIDDEN'},{status:403});}
  const limit=await consumeRateLimit('finance-entry:'+user.id,30,600);
  if(!limit.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
  const form=await boundedForm(req,4096).catch(()=>null);
  if(!form)return Response.json({error:'INVALID_REQUEST'},{status:400});
  const date=String(form.get('operation_date')??'');
  const desc=String(form.get('description')??'').trim();
  const kind=String(form.get('kind')??'');
  const amount=String(form.get('amount_net')??'');
  const iva=String(form.get('iva_rate')??'');
  const retention=String(form.get('retention_code')??'');
  const creditable=form.get('iva_creditable')==='1';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date||desc.length<3||desc.length>180||
    !/^\d{1,9}(\.\d{1,2})?$/.test(amount)||!['income','expense'].includes(kind)||!['0','0.16'].includes(iva)||
    !['none','professional_general','professional_resico'].includes(retention))return Response.json({error:'INVALID_FORM'},{status:400});
  if(kind==='income'&&(creditable||retention!=='none')||kind==='expense'&&iva==='0'&&creditable)return Response.json({error:'INVALID_TAX_TREATMENT'},{status:400});
  let e;
  try{e=computeEntry({operation_date:date,description:desc,kind:kind as 'income'|'expense',
    amount_net:Number(amount),iva_rate:Number(iva) as 0|0.16,iva_creditable:creditable,retention_code:retention as RetentionCode});}
  catch{return Response.json({error:'INVALID_FORM'},{status:400});}
  const admin=createAdminSupabase();
  const {data:inserted,error}=await admin.from('finance_entries').insert({...e,source:'manual',status:'confirmed',created_by:user.id}).select('id').single();
  if(error||!inserted)return Response.json({error:'ENTRY_FAILED'},{status:500});
  await admin.from('admin_audit_log').insert({actor_user_id:user.id,action:'finance_entry_manual_created',target_type:'finance_entry',target_id:inserted.id,metadata:{date,kind,amount_net:e.amount_net}});
  return Response.redirect(new URL('/internal/finance?created=1',req.url),303);
}
