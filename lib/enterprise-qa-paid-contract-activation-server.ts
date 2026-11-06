import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid,workspaceSandboxEnabled} from './workspace-sandbox';
import {enterpriseQuoteOwnerActionsEnabled} from './enterprise-quote-owner-actions-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {enterpriseTestPaidTermsEnabled} from './enterprise-test-paid-term-server';

/**
 * The QA-only writer exercises Garciloga's REAL organization entitlement table,
 * but is never a live billing path. All new modules need explicit mapping
 * certification, a signed TEST invoice and owner confirmation. OFF by default.
 */
export function enterpriseQaPaidActivationEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceSandboxEnabled(env) &&
  enterpriseQuoteOwnerActionsEnabled(env) &&
  enterpriseTestPaidTermsEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_QA_LICENSE_ACTIVATION==='1' &&
  env.GARCILOGA_ENTERPRISE_QA_ACTIVATION_SCHEMA_VERIFIED==='1';
}

export type QaPaidActivationResult={
 state:'applied'|'already_applied';
 organizationId:string;
 quoteId:string;
 seatLimit:number;
 grantsTestEntitlements:true;
 touchesLiveBilling:false;
};
export async function applyEnterpriseQaPaidActivation(args:{
 organizationId:string;quoteId:string;expectedRevision:number;
 stripeInvoiceId:string;requestKey:string;ownerUserId:string;
}):Promise<QaPaidActivationResult>{
 if(!enterpriseQaPaidActivationEnabled())throw Error('QA_ACTIVATION_DISABLED');
 if(![args.organizationId,args.quoteId,args.requestKey,args.ownerUserId].every(isUuid)||
    !Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<1||
    !/^in_[A-Za-z0-9]+$/.test(args.stripeInvoiceId))
  throw Error('QA_ACTIVATION_INVALID_INPUT');

 // Owner-only helper checks profile, support mode, platform internal owner
 // membership, quote amount and tenant; DB also independently checks owner.
 const detail=await reviewOwnerDetail(args.quoteId);
 if(!detail||!detail.amountVerified||detail.quote.organizationId!==args.organizationId||
   detail.quote.state!=='owner_approved'||
   detail.quote.revision!==args.expectedRevision)
  throw Error('QA_ACTIVATION_QUOTE_NOT_APPROVED');
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc('enterprise_modular_qa_apply_paid_contract',{
  p_organization_id:args.organizationId,
  p_quote_id:args.quoteId,
  p_revision:args.expectedRevision,
  p_stripe_invoice_id:args.stripeInvoiceId,
  p_request_key:args.requestKey,
  p_actor_id:args.ownerUserId
 });
 if(error){
  if(/QA_ACTIVATION_(MODULE_NOT_CERTIFIED|BASE_NOT_CERTIFIED|LEGACY_MIGRATION_REQUIRED|EXISTING_RIGHT_COLLISION|PAID_INVOICE_MISMATCH|ORGANIZATION_ALREADY_ACTIVATED|IDEMPOTENCY_CONFLICT|CATALOG_CERTIFICATE_CHANGED)/.test(error.message??''))
   throw Error('QA_ACTIVATION_NOT_READY');
  if(/QA_ACTIVATION_VERIFIED_OWNER_REQUIRED/.test(error.message??''))
   throw Error('QA_ACTIVATION_OWNER_FORBIDDEN');
  throw Error('QA_ACTIVATION_DB_UNAVAILABLE');
 }
 const result=data as Partial<QaPaidActivationResult>|null;
 if(!result||!['applied','already_applied'].includes(result.state??'')||
  result.organizationId!==args.organizationId||
  result.quoteId!==args.quoteId||
  result.grantsTestEntitlements!==true||result.touchesLiveBilling!==false||
  typeof result.seatLimit!=='number'||!Number.isSafeInteger(result.seatLimit)||
  result.seatLimit<5)
  throw Error('QA_ACTIVATION_RPC_RESULT_INVALID');
 return result as QaPaidActivationResult;
}
