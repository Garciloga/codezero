import {internalCenterEnabled} from '../../../../../lib/internal-feature';
import {createAdminSupabase} from '../../../../../lib/admin';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireInternalPermission} from '../../../../../lib/internal-access';
import {stripeBalanceSummary} from '../../../../../lib/stripe-balance-summary';
import type {StripeBalanceEvidence} from '../../../../../lib/stripe-balance-evidence';
export async function GET(){
 if(!internalCenterEnabled())return Response.json({error:'NOT_FOUND'},{status:404});
 const {data:{user}}=await getServerUser();
 if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 try{await requireInternalPermission(user.id,'finance.view');}
 catch{return Response.json({error:'FORBIDDEN'},{status:403});}
 const {data,error}=await createAdminSupabase().rpc('finance_stripe_balance_snapshot');
 if(error||!Array.isArray(data)||data.length>20000)
  return Response.json({error:'FINANCE_EVIDENCE_UNAVAILABLE'},{status:503});
 try{
  const summary=stripeBalanceSummary(data as StripeBalanceEvidence[]);
  return Response.json({type:'stripe_balance_only',summary},
    {headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'FINANCE_EVIDENCE_INVALID'},{status:503});}
}
