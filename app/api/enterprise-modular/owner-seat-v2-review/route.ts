import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {
 enterpriseQaV2SeatOwnerReviewEnabled,decideEnterpriseQaV2SeatRequest
} from '../../../../lib/enterprise-qa-v2-seat-actions-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(code:string,status:number)=>Response.json({error:code},{status,headers});

/** Founder-only QA approval. Never executes billing or modifies seats. */
export async function POST(req:Request){
 if(!enterpriseQaV2SeatOwnerReviewEnabled())
  return fail('QA_V2_OWNER_REVIEW_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}
 catch{return fail('INVALID_FORM',400);}
 const allowed=new Set(['organization_id','quote_id','request_id',
  'operation_key','decision','reason','confirmation']);
 if([...form.keys()].some(k=>!allowed.has(k))||
    [...allowed].some(k=>form.getAll(k).length>1))
  return fail('QA_V2_OWNER_REVIEW_INVALID_FORM',400);
 const requestId=form.get('request_id'),
  organizationId=form.get('organization_id'),
  quoteId=form.get('quote_id'),operationKey=form.get('operation_key'),
  decision=form.get('decision'),reason=form.get('reason');
 if(![requestId,organizationId,quoteId,operationKey].every(isUuid)||
    !['approve_for_qa_review','reject'].includes(String(decision))||
    form.get('confirmation')!=='I_CONFIRM_QA_V2_OWNER_REVIEW_NO_BILLING'||
    (decision==='approve_for_qa_review'&&reason!==null)||
    (decision==='reject'&&
      (typeof reason!=='string'||reason.trim().length<10||
       reason.trim().length>500||/[\u0000-\u001f]/.test(reason))))
  return fail('QA_V2_OWNER_REVIEW_INVALID_VALUES',400);
 try{
  const rate=await consumeRateLimit('enterprise-qa-v2-owner-review:'+user.id,5,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const saved=await decideEnterpriseQaV2SeatRequest({
   requestId:requestId as string,organizationId:organizationId as string,
   quoteId:quoteId as string,operationKey:operationKey as string,
   actorId:user.id,
   decision:decision as 'approve_for_qa_review'|'reject',
   reason:typeof reason==='string'?reason.trim():undefined
  });
  return Response.json({...saved,createsCharge:false,
   changesLegacyContract:false,grantsEntitlements:false},{headers});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['REVIEW_FORBIDDEN','QA_V2_OWNER_REVIEW_FORBIDDEN',
      'QA_SEAT_V2_OWNER_DENIED'].includes(code))
   return fail('FORBIDDEN',403);
  if(['QA_V2_OWNER_REVIEW_REQUEST_INVALID','QA_V2_OWNER_REVIEW_DB_REJECTED',
      'QA_SEAT_V2_REVIEW_CONFLICT','QA_SEAT_V2_REVIEW_QUOTE_STALE'].includes(code))
   return fail('QA_V2_OWNER_REVIEW_CHANGED',409);
  return fail('QA_V2_OWNER_REVIEW_UNAVAILABLE',503);
 }
}
