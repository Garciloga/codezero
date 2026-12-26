import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {
 enterpriseQaSeatTestExecutionEnabled,executeEnterpriseQaSeatTestIncrease
} from '../../../../lib/enterprise-qa-seat-test-execution-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(code:string,status:number)=>Response.json({error:code},{
 status,headers:noStore
});
/**
 * Platform founder only; the explicit TEST mutation opt-in is separate
 * from previously recording a commercial QA review. Disabled by default.
 */
export async function POST(req:Request){
 if(!enterpriseQaSeatTestExecutionEnabled())
  return fail('QA_SEAT_TEST_EXECUTION_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}
 catch{return fail('INVALID_FORM',400);}
 const allowed=new Set(['request_id','organization_id','quote_id',
  'operation_key','confirmation']);
 if([...form.keys()].some(key=>!allowed.has(key))||
    [...allowed].some(key=>form.getAll(key).length>1))
  return fail('QA_SEAT_TEST_EXECUTION_INVALID_FORM',400);
 const requestId=form.get('request_id'),organizationId=form.get('organization_id'),
  quoteId=form.get('quote_id'),operationKey=form.get('operation_key'),
  confirmation=form.get('confirmation');
 if(![requestId,organizationId,quoteId,operationKey].every(isUuid)||
    confirmation!=='I_AUTHORIZE_ONE_STRIPE_TEST_SEAT_INCREASE')
  return fail('EXPLICIT_STRIPE_TEST_EXECUTION_CONFIRMATION_REQUIRED',400);
 try{
  const rate=await consumeRateLimit('enterprise-qa-seat-test-execution:'+user.id,2,3600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const result=await executeEnterpriseQaSeatTestIncrease({
   requestId:requestId as string,organizationId:organizationId as string,
   quoteId:quoteId as string,operationKey:operationKey as string,
   actorId:user.id,explicitTestExecutionConsent:true
  });
  return Response.json(result,{headers:noStore});
 }catch(err){
  const code=err instanceof Error?err.message:'';
  if(['REVIEW_FORBIDDEN','QA_SEAT_TEST_EXECUTION_OWNER_REVIEW_REQUIRED',
      'QA_SEAT_TEST_EXECUTION_OWNER_REQUIRED'].includes(code))
    return fail('FORBIDDEN',403);
  if(['QA_SEAT_TEST_EXECUTION_QUOTE_NOT_READY',
      'QA_SEAT_TEST_EXECUTION_REQUEST_INVALID',
      'QA_SEAT_TEST_EXECUTION_PROVIDER_SCOPE_CHANGED',
      'QA_SEAT_TEST_EXECUTION_PRICE_CHANGED',
      'QA_SEAT_TEST_EXECUTION_AMOUNT_OVER_CAP',
      'QA_SEAT_TEST_EXECUTION_RESERVATION_REQUIRES_RECONCILIATION',
      'QA_SEAT_TEST_EXECUTION_IDEMPOTENCY_CONFLICT',
      'QA_SEAT_TEST_EXECUTION_SUBSCRIPTION_ALREADY_RESERVED'].includes(code))
    return fail('QA_SEAT_TEST_EXECUTION_CHANGED_REVIEW_REQUIRED',409);
  // Once reserved, a Stripe transport failure is ambiguous; NEVER retry
  // the provider update automatically. Use signed webhook reconciliation.
  return fail('QA_SEAT_TEST_EXECUTION_RECONCILE_MANUALLY',503);
 }
}
