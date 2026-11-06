import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {
 enterpriseQaSeatRequestsEnabled,submitEnterpriseQaSeatRequest
} from '../../../../lib/enterprise-qa-seat-request-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(error:string,status:number)=>Response.json({error},{status,headers:noStore});

/** QA request only. No contract, Stripe Live or entitlement change. */
export async function POST(req:Request){
 if(!enterpriseQaSeatRequestsEnabled())return fail('QA_SEAT_REQUEST_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail('INVALID_FORM',400);}
 const organizationId=form.get('organization_id'),quoteId=form.get('quote_id'),
  requestId=form.get('request_id'),operationKey=form.get('operation_key'),
  checkoutRequestKey=form.get('checkout_request_key'),
  seatsRaw=form.get('requested_seats');
 const allowed=new Set(['organization_id','quote_id','request_id',
  'operation_key','checkout_request_key','requested_seats','confirmation']);
 if([...form.keys()].some(k=>!allowed.has(k))||
    [...allowed].some(k=>form.getAll(k).length>1)||
    ![organizationId,quoteId,requestId,operationKey].every(isUuid)||
    (checkoutRequestKey!==null&&!isUuid(checkoutRequestKey))||
    typeof seatsRaw!=='string'||!/^[1-9][0-9]{0,5}$/.test(seatsRaw)||
    form.get('confirmation')!=='I_CONFIRM_QA_SEAT_CHANGE_REVIEW_ONLY')
  return fail('QA_SEAT_REQUEST_INVALID_INPUT',400);
 const requestedSeats=Number(seatsRaw);
 if(!Number.isSafeInteger(requestedSeats)||requestedSeats<5||requestedSeats>100000)
  return fail('QA_SEAT_REQUEST_INVALID_SEATS',400);
 try{
  const rate=await consumeRateLimit('enterprise-qa-seat-request:'+user.id+':'+organizationId,5,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const saved=await submitEnterpriseQaSeatRequest({
   organizationId:organizationId as string,quoteId:quoteId as string,
   requestId:requestId as string,operationKey:operationKey as string,
   checkoutRequestKey:checkoutRequestKey===null?undefined:checkoutRequestKey as string,
   requestedSeats,actorId:user.id,explicitCustomerConsent:true
  });
  return Response.json({...saved,createsCharge:false,
   changesContract:false,grantsEntitlements:false},{headers:noStore});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['CUSTOMER_QUOTE_FORBIDDEN','TEST_SEAT_PREVIEW_FORBIDDEN',
      'QA_SEAT_CHANGE_MANAGER_DENIED'].includes(code))
   return fail('FORBIDDEN',403);
  if(['QA_SEAT_CHANGE_PENDING_REQUEST_EXISTS','QA_SEAT_CHANGE_IDEMPOTENCY_CONFLICT',
      'QA_SEAT_REQUEST_PROVIDER_NOT_VERIFIED','TEST_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED',
      'TEST_SEAT_PREVIEW_PAID_RECEIPT_REQUIRED'].includes(code))
   return fail('QA_SEAT_CHANGE_REVIEW_REQUIRED',409);
  return fail('QA_SEAT_REQUEST_UNAVAILABLE',503);
 }
}
