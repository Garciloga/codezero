import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {
 enterpriseTestCancellationEnabled,scheduleEnterpriseTestCancellation
} from '../../../../lib/enterprise-test-cancellation-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(error:string,status:number)=>Response.json({error},{status,headers:noStore});

export async function POST(req:Request){
 if(!enterpriseTestCancellationEnabled())return fail('TEST_CANCELLATION_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail('INVALID_FORM',400);}
 const organizationId=form.get('organization_id'),
  quoteId=form.get('quote_id'),requestKey=form.get('request_key');
 if(typeof organizationId!=='string'||!isUuid(organizationId)||
    typeof quoteId!=='string'||!isUuid(quoteId)||
    typeof requestKey!=='string'||!isUuid(requestKey)||
    form.get('action')!=='schedule_at_period_end'||
    form.get('confirmation')!=='I_CONFIRM_TEST_CANCELLATION_AT_PERIOD_END'||
    ['organization_id','quote_id','request_key','action','confirmation'].some(x=>form.getAll(x).length!==1))
  return fail('TEST_CANCELLATION_INVALID_REQUEST',400);
 try{
  const rate=await consumeRateLimit('enterprise-test-cancel:'+user.id+':'+organizationId,5,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const result=await scheduleEnterpriseTestCancellation({
   organizationId,quoteId,requestKey,actorId:user.id
  });
  return Response.json(result,{headers:noStore});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(code==='TEST_CANCELLATION_FORBIDDEN'||code==='CUSTOMER_QUOTE_FORBIDDEN')
   return fail('FORBIDDEN',403);
  if(code==='TEST_CANCELLATION_SUBSCRIPTION_NOT_ACTIVE')
   return fail('TEST_SUBSCRIPTION_NOT_ACTIVE',409);
  if(code==='TEST_CANCELLATION_PAID_PERIOD_EXPIRED'||
     code==='TEST_CANCELLATION_PAID_TERM_REQUIRED')
   return fail('TEST_CANCELLATION_REQUIRES_VERIFIED_PAID_TERM',409);
  if(code==='TEST_CANCELLATION_INTENT_NOT_FOUND')
   return fail('TEST_SUBSCRIPTION_NOT_FOUND',404);
  return fail('TEST_CANCELLATION_UNAVAILABLE',503);
 }
}
