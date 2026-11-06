import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {enterpriseTestSeatPreviewEnabled,previewEnterpriseTestSeatChange}
 from '../../../../lib/enterprise-test-seat-amendment-preview-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(status:number,error:string)=>Response.json({error},{status,headers:noStore});

/** TEST-only estimate. Never changes Stripe subscriptions or Garciloga access. */
export async function POST(req:Request){
 if(!enterpriseTestSeatPreviewEnabled())return fail(404,'TEST_SEAT_PREVIEW_DISABLED');
 if(!trustedWorkspaceMutation(req))return fail(403,'UNTRUSTED_ORIGIN');
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail(401,'VERIFIED_SESSION_REQUIRED');
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail(400,'INVALID_FORM');}
 const organizationId=form.get('organization_id'),
 quoteId=form.get('quote_id'),requestKey=form.get('request_key'),
 seatsRaw=form.get('target_seats');
 if(typeof organizationId!=='string'||!isUuid(organizationId)||
    typeof quoteId!=='string'||!isUuid(quoteId)||
    (requestKey!==null&&(typeof requestKey!=='string'||!isUuid(requestKey)))||
    typeof seatsRaw!=='string'||!/^[1-9][0-9]{0,5}$/.test(seatsRaw)||
    ['organization_id','quote_id','target_seats'].some(k=>form.getAll(k).length!==1)||
    form.getAll('request_key').length>1)
  return fail(400,'TEST_SEAT_PREVIEW_INVALID_REQUEST');
 const requestedSeats=Number(seatsRaw);
 if(!Number.isSafeInteger(requestedSeats)||requestedSeats<5||requestedSeats>100000)
  return fail(400,'TEST_SEAT_PREVIEW_INVALID_SEATS');
 try{
  const limit=await consumeRateLimit('enterprise-test-seat-preview:'+user.id+':'+organizationId,6,600);
  if(!limit.allowed)return fail(429,'RATE_LIMITED');
 }catch{return fail(503,'RATE_LIMIT_UNAVAILABLE');}
 try{
  const result=await previewEnterpriseTestSeatChange({
   organizationId,quoteId,requestKey:typeof requestKey==='string'?requestKey:undefined,
   actorId:user.id,requestedSeats
  });
  return Response.json(result,{headers:noStore});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(code==='CUSTOMER_QUOTE_FORBIDDEN'||code==='TEST_SEAT_PREVIEW_FORBIDDEN')
   return fail(403,'FORBIDDEN');
  if(code==='TEST_SEAT_PREVIEW_PAID_RECEIPT_REQUIRED'||
     code==='TEST_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED'||
     code==='TEST_SEAT_CHANGE_PERIOD_INVALID'||
     code==='TEST_SEAT_CHANGE_INACTIVE_SUBSCRIPTION')
   return fail(409,'TEST_CURRENT_PAID_PERIOD_NOT_VERIFIED');
  if(code==='TEST_SEAT_PREVIEW_INTENT_AMBIGUOUS')
   return fail(409,'TEST_SEAT_PREVIEW_SELECT_SUBSCRIPTION');
  if(code==='TEST_SEAT_PREVIEW_INTENT_MISMATCH')
   return fail(404,'TEST_SUBSCRIPTION_NOT_FOUND');
  return fail(503,'TEST_SEAT_PREVIEW_UNAVAILABLE');
 }
}
