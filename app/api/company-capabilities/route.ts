import {companyContext} from '../../../lib/company-server.ts';
import {companyCapabilityDecision} from '../../../lib/capability-decision-server.ts';
import {featureById} from '../../../lib/feature-catalog.ts';

export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;

/**
 * Read-only capability preflight for this authenticated company member.
 * Not an access token: each real endpoint must apply its own RLS/API guard.
 * Unknown company and non-member are deliberately indistinguishable.
 */
export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const org=params.get('organization');
 const featureId=params.get('feature');
 if(!org||!featureId||featureId.length>100||!featureById(featureId))
  return Response.json({error:'NOT_FOUND'},{status:404,headers});
 const ctx=await companyContext(org);
 if(!ctx)return Response.json({error:'NOT_FOUND'},{status:404,headers});
 const decision=await companyCapabilityDecision(ctx,org,featureId);
 if(!decision)return Response.json({error:'NOT_FOUND'},{status:404,headers});
 return Response.json({
  featureId:decision.featureId,
  status:decision.state,
  verified:decision.state==='permission_verified',
  routePreflight:decision.state==='legacy_prerequisites_verified',
  purchasePath:decision.state==='purchase_path_available',
  serviceEntry:decision.state==='talent_service_entry',
  // No plan, seat assignments, other user identities or Stripe data returned.
 },{headers});
}
