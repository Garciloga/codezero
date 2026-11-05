import {getServerUser} from '../../../../lib/supabase-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {enterpriseQuoteOwnerActionsEnabled} from '../../../../lib/enterprise-quote-owner-actions-server';
import {reviewOwnerDetail,reviewOwnerDecisionReplay} from '../../../../lib/enterprise-quote-owner-review-server';
import {changeEnterpriseQuote} from '../../../../lib/enterprise-quote-persistence-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(code:string,status:number)=>
 Response.json({error:code},{status,headers:noStore});

/**
 * Approval / rejection exclusively in a deliberately enabled SANDBOX.
 * Neither action charges money, provisions seats, nor activates modules.
 * Source of truth is the owner-verified server session and transactional DB.
 */
export async function POST(req:Request){
 if(!enterpriseQuoteOwnerActionsEnabled())return fail('DECISIONS_NOT_AVAILABLE',404);
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))
   return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id))return fail('UNAUTHENTICATED',401);

 // Fail closed on rate-limit service outage. Never use in-memory throttling.
 try{
  const limit=await consumeRateLimit('enterprise-quote-decision:'+user.id,10,600);
  if(!limit.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}

 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail('INVALID_FORM',400);}
 const quoteId=form.get('quote_id');
 const requestKey=form.get('request_key');
 const rawRevision=form.get('expected_revision');
 const decision=form.get('decision');
 const confirmation=form.get('confirmation');
 const reason=form.get('reason');
 if(typeof quoteId!=='string'||!isUuid(quoteId)||
    typeof requestKey!=='string'||!isUuid(requestKey)||
    typeof rawRevision!=='string'||!/^([1-9][0-9]{0,8})$/.test(rawRevision)||
    (decision!=='approve'&&decision!=='reject')||
    confirmation!=='I_CONFIRM_NO_PAYMENT'||
    (reason!==null&&typeof reason!=='string'))
   return fail('INVALID_DECISION',400);
 const expectedRevision=Number(rawRevision);
 if(!Number.isSafeInteger(expectedRevision))return fail('INVALID_REVISION',400);
 if(decision==='reject'&&
    (typeof reason!=='string'||reason.trim().length<10||reason.trim().length>500||
     /[\u0000-\u001f]/.test(reason)))
   return fail('REJECTION_REASON_REQUIRED',400);
 // Approval is a commercial decision, NOT a payment/customer charge.
 if(decision==='approve'&&reason!==null&&reason!=='')
   return fail('UNEXPECTED_REASON',400);

 try{
  const detail=await reviewOwnerDetail(quoteId);
  if(!detail)return fail('QUOTE_NOT_FOUND',404);
  // A lost response can be replayed by looking up the EXACT committed event.
  // Never infer a successful decision solely from the current quote state.
  const replay=await reviewOwnerDecisionReplay({
    quoteId,organizationId:detail.quote.organizationId,requestKey,
    expectedRevision,decision,reason:decision==='reject'?(reason as string).trim():undefined
  });
  if(replay)return Response.json({
   kind:'commercial_quote_decision',status:replay.state,
   quoteId,revision:replay.revision,replayed:true,
   createsCharge:false,grantsEntitlements:false
  },{headers:noStore});
  if(!detail.amountVerified||
     detail.quote.state!=='submitted'||
     detail.quote.revision!==expectedRevision||
     !Number.isFinite(Date.parse(detail.quote.expiresAt))||
     Date.parse(detail.quote.expiresAt)<=Date.now())
   return fail('QUOTE_NOT_APPROVABLE',409);
  const action=decision==='approve'?{kind:'approve' as const}:
   {kind:'reject' as const,reason:(reason as string).trim()};
  const result=await changeEnterpriseQuote({
    organizationId:detail.quote.organizationId,quoteId,requestKey,
    expectedRevision,action
  });
  return Response.json({
   kind:'commercial_quote_decision',status:result.state,
   quoteId:result.quoteId,revision:result.revision,
   createsCharge:false,grantsEntitlements:false,
  },{headers:noStore});
 }catch(e){
  if(e instanceof Error&&
    ['REVIEW_FORBIDDEN','PLATFORM_OWNER_REQUIRED','UNAUTHENTICATED'].includes(e.message))
   return fail('FORBIDDEN',403);
  if(e instanceof Error&&
    ['QUOTE_REVISION_CONFLICT','QUOTE_EXPIRED','QUOTE_NOT_APPROVABLE',
     'QUOTE_NOT_FOUND_OR_STALE','UNSUBMITTED_OR_UNCONSENTED_QUOTE',
     'QUOTE_NOT_SUBMITTED','REJECTION_REASON_REQUIRED'].includes(e.message))
   return fail('QUOTE_CHANGED_OR_UNAVAILABLE',409);
  return fail('DECISION_SERVICE_UNAVAILABLE',503);
 }
}
