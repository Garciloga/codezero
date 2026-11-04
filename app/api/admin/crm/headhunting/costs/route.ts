import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';

export const runtime='nodejs';
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
const costKinds=new Set(['sourcing','interviews','assessment','provider','advertising','tools','travel','other']);
const amountToCents=(text:string)=>{
 if(!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(text))return null;
 const amount=Math.round(Number(text)*100);
 return Number.isSafeInteger(amount)&&amount>0&&amount<=100000000000?amount:null;
};
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return fail('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return fail('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('harkat-case-costs:'+staff.user.id,50,3600)).allowed)return fail('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>7000)return fail('TALENT_INVALID_INPUT',413);
 const form=await req.formData();
 const action=String(form.get('action')??''),requestId=String(form.get('requestId')??'');
 if(!isUuid(requestId)||!['add','void'].includes(action))return fail('TALENT_INVALID_INPUT');
 const db=createAdminSupabase();
 const engagement=await db.from('talent_employer_requests').select('id,quoted_currency').eq('id',requestId).maybeSingle();
 if(engagement.error)return fail('TALENT_UNAVAILABLE',503);
 if(!engagement.data)return fail('TALENT_NOT_FOUND',404);
 const back=(result:string)=>{
  const u=new URL('/admin/crm/headhunting/costos',req.url);
  u.searchParams.set('case',requestId);u.searchParams.set('result',result);
  return NextResponse.redirect(u,303);
 };
 if(action==='void'){
  const id=String(form.get('costId')??'');
  if(!isUuid(id))return fail('TALENT_INVALID_INPUT');
  const updated=await db.from('talent_employer_case_costs')
   .update({voided_at:new Date().toISOString(),voided_by:staff.user.id})
   .eq('id',id).eq('request_id',requestId).is('voided_at',null).select('id').maybeSingle();
  if(updated.error)return fail('TALENT_COST_UNAVAILABLE',503);
  if(!updated.data)return fail('TALENT_INVALID_TRANSITION',409);
  return back('voided');
 }
 const kind=String(form.get('kind')??''),description=String(form.get('description')??'').trim();
 const currency=String(form.get('currency')??''),date=String(form.get('incurredOn')??'');
 const amount=amountToCents(String(form.get('amount')??'').trim());
 if(!costKinds.has(kind)||description.length<8||description.length>350||!['MXN','USD'].includes(currency)||
    amount===null||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
    Date.parse(date)>Date.now()+86400000)return fail('TALENT_INVALID_INPUT');
 // Do not manufacture a combined margin across currencies.
 if(engagement.data.quoted_currency&&engagement.data.quoted_currency!==currency)
  return fail('TALENT_COST_CURRENCY_MISMATCH',409);
 const added=await db.from('talent_employer_case_costs')
   .insert({request_id:requestId,kind,description,amount_cents:amount,currency,incurred_on:date,created_by:staff.user.id})
   .select('id').single();
 if(added.error)return fail('TALENT_COST_UNAVAILABLE',503);
 return back('saved');
}
