import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {
 enterpriseQaV2SeatRequestEnabled,submitEnterpriseQaV2SeatRequest
} from '../../../../lib/enterprise-qa-v2-seat-actions-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(code:string,status:number)=>Response.json({error:code},{status,headers});

/** Manager consent is ONLY for QA review; no billing or entitlements. */
export async function POST(req:Request){
 if(!enterpriseQaV2SeatRequestEnabled())
  return fail('QA_V2_REQUEST_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}
 catch{return fail('INVALID_FORM',400);}
 const allowed=new Set(['organization_id','quote_id','request_id',
  'operation_key','requested_seats','maximum_cents','confirmation']);
 if([...form.keys()].some(k=>!allowed.has(k))||
    [...allowed].some(k=>form.getAll(k).length>1))
  return fail('QA_V2_REQUEST_INVALID_FORM',400);
 const organizationId=form.get('organization_id'),
  quoteId=form.get('quote_id'),requestId=form.get('request_id'),
  operationKey=form.get('operation_key'),
  seatsRaw=form.get('requested_seats'),
  maxRaw=form.get('maximum_cents');
 if(![organizationId,quoteId,requestId,operationKey].every(isUuid)||
    typeof seatsRaw!=='string'||!/^[1-9][0-9]{0,5}$/.test(seatsRaw)||
    typeof maxRaw!=='string'||!/^[1-9][0-9]{0,7}$/.test(maxRaw)||
    form.get('confirmation')!=='I_CONFIRM_QA_V2_SEAT_REVIEW_NO_BILLING')
  return fail('QA_V2_REQUEST_EXPLICIT_CONSENT_REQUIRED',400);
 const seats=Number(seatsRaw),maximum=Number(maxRaw);
 if(!Number.isSafeInteger(seats)||seats<7||seats>100000||
    !Number.isSafeInteger(maximum)||maximum<1||
    maximum>Number(process.env.GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_MAX_CENTS))
  return fail('QA_V2_REQUEST_INVALID_VALUES',400);
 try{
  const rate=await consumeRateLimit(
   'enterprise-qa-v2-seat-request:'+user.id+':'+organizationId,3,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const saved=await submitEnterpriseQaV2SeatRequest({
   requestId:requestId as string,operationKey:operationKey as string,
   organizationId:organizationId as string,quoteId:quoteId as string,
   actorId:user.id,newSeats:seats,maximumCents:maximum,explicitConsent:true
  });
  return Response.json({...saved,createsCharge:false,
   changesLegacyContract:false,grantsEntitlements:false},{headers});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['CUSTOMER_QUOTE_FORBIDDEN','QA_V2_REQUEST_MANAGER_FORBIDDEN',
    'QA_SEAT_V2_MANAGER_DENIED','INTERNAL_ORG_NO_CHARGE'].includes(code))
   return fail('FORBIDDEN',403);
  if(['QA_V2_REQUEST_STRIPE_SCOPE_CHANGED','QA_V2_REQUEST_CHAIN_CONFLICT',
    'QA_V2_REQUEST_FIRST_SIGNED_INCREASE_REQUIRED',
    'QA_V2_REQUEST_ORIGINAL_ANNUAL_MISSING',
    'QA_V2_REQUEST_ANNUAL_SCOPE_MISMATCH',
    'QA_V2_REQUEST_QUOTE_NOT_APPROVED',
    'QA_V2_REQUEST_SEATS_INVALID',
    'QA_V2_REQUEST_MAXIMUM_EXCEEDED',
    'QA_V2_REQUEST_DB_REJECTED'].includes(code))
   return fail('QA_V2_REQUEST_REVIEW_REQUIRED',409);
  return fail('QA_V2_REQUEST_UNAVAILABLE',503);
 }
}
