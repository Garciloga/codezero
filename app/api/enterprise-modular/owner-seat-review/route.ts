import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {
 enterpriseQaSeatOwnerDecisionsEnabled,decideEnterpriseQaSeatRequest
} from '../../../../lib/enterprise-qa-seat-request-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(error:string,status:number)=>Response.json({error},{status,headers:noStore});

/** Founder-only QA review; approval never schedules a Stripe mutation. */
export async function POST(req:Request){
 if(!enterpriseQaSeatOwnerDecisionsEnabled())return fail('QA_SEAT_OWNER_REVIEW_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail('INVALID_FORM',400);}
 const requestId=form.get('request_id'),organizationId=form.get('organization_id'),
  quoteId=form.get('quote_id'),operationKey=form.get('operation_key'),
  decision=form.get('decision'),reason=form.get('reason');
 const allowed=new Set(['request_id','organization_id','quote_id',
  'operation_key','decision','reason','confirmation']);
 if([...form.keys()].some(k=>!allowed.has(k))||
    [...allowed].some(k=>form.getAll(k).length>1)||
    ![requestId,organizationId,quoteId,operationKey].every(isUuid)||
    !['approve_for_qa_review','reject'].includes(String(decision))||
    form.get('confirmation')!=='I_CONFIRM_QA_REVIEW_NOT_BILLING'||
    (reason!==null&&typeof reason!=='string')||
    (decision==='approve_for_qa_review'&&reason!==null)||
    (decision==='reject'&&(
      typeof reason!=='string'||reason.trim().length<10||
      reason.trim().length>500||/[\u0000-\u001f]/.test(reason))))
  return fail('QA_SEAT_OWNER_REVIEW_INVALID',400);
 try{
  const rate=await consumeRateLimit('enterprise-qa-seat-owner-review:'+user.id,10,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const saved=await decideEnterpriseQaSeatRequest({
   requestId:requestId as string,organizationId:organizationId as string,
   quoteId:quoteId as string,operationKey:operationKey as string,
   actorId:user.id,decision:decision as 'approve_for_qa_review'|'reject',
   reason:typeof reason==='string'?reason.trim():undefined
  });
  return Response.json({...saved,createsCharge:false,
   changesContract:false,grantsEntitlements:false},{headers:noStore});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['REVIEW_FORBIDDEN','QA_SEAT_CHANGE_OWNER_DENIED',
      'SEAT_CHANGE_REVIEW_OWNER_REQUIRED'].includes(code))
   return fail('FORBIDDEN',403);
  if(['QA_SEAT_REVIEW_QUOTE_STALE','QA_SEAT_REVIEW_QUOTE_NOT_APPROVED',
      'QA_SEAT_CHANGE_REVIEW_CONFLICT','QA_SEAT_CHANGE_REVIEW_EXPIRED'].includes(code))
   return fail('QA_SEAT_REVIEW_CHANGED',409);
  return fail('QA_SEAT_REVIEW_UNAVAILABLE',503);
 }
}
