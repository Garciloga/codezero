import {internalCenterEnabled} from '../../../../../lib/internal-feature';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireInternalPermission} from '../../../../../lib/internal-access';
import {createAdminSupabase} from '../../../../../lib/admin';
import {stripePayoutSummary} from '../../../../../lib/stripe-payout-summary';
export async function GET(){
 if(!internalCenterEnabled())return Response.json({error:'NOT_FOUND'},{status:404});
 const {data:{user}}=await getServerUser();
 if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 try{await requireInternalPermission(user.id,'finance.view');}
 catch{return Response.json({error:'FORBIDDEN'},{status:403});}
 try{
  const {data,error}=await createAdminSupabase().rpc('finance_stripe_payout_snapshot');
  if(error)return Response.json({error:'PAYOUT_REPORT_UNAVAILABLE'},{status:503});
  const summary=stripePayoutSummary(data);
  return Response.json({source:'stripe_payout_evidence',summary},
   {headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'PAYOUT_REPORT_INVALID'},{status:503});}
}
