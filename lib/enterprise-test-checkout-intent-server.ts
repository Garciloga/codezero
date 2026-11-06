import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';

export type EnterpriseTestIntent={
 requestKey:string;organizationId:string;quoteId:string;quoteRevision:number;
 actorId:string;priceId:string;seatCount:number;expectedAnnualCents:number;
 checkoutSessionId:string|null;expiresAt:string;
};
type IntentRow={
 request_key:string;organization_id:string;quote_id:string;quote_revision:number;
 created_by:string;stripe_price_id:string;seat_count:number;expected_total_cents:number;
 checkout_session_id:string|null;expires_at:string;currency:string;
};
const fields='request_key,organization_id,quote_id,quote_revision,created_by,stripe_price_id,seat_count,expected_total_cents,checkout_session_id,expires_at,currency';

export function safeEnterpriseTestIntent(row:IntentRow):EnterpriseTestIntent{
 if(!isUuid(row.request_key)||!isUuid(row.organization_id)||!isUuid(row.quote_id)||
    !isUuid(row.created_by)||!Number.isSafeInteger(row.quote_revision)||row.quote_revision<1||
    !/^price_[a-zA-Z0-9]+$/.test(row.stripe_price_id)||
    !Number.isSafeInteger(row.seat_count)||row.seat_count<5||
    !Number.isSafeInteger(row.expected_total_cents)||row.expected_total_cents<=0||
    row.currency!=='mxn'||(row.checkout_session_id!==null&&
      !/^cs_test_[A-Za-z0-9]+$/.test(row.checkout_session_id)))
   throw Error('TEST_INTENT_CORRUPT');
 return {
  requestKey:row.request_key,organizationId:row.organization_id,
  quoteId:row.quote_id,quoteRevision:row.quote_revision,actorId:row.created_by,
  priceId:row.stripe_price_id,seatCount:row.seat_count,
  expectedAnnualCents:row.expected_total_cents,
  checkoutSessionId:row.checkout_session_id,expiresAt:row.expires_at
 };
}
function assertIntentMatch(saved:EnterpriseTestIntent,expected:Omit<EnterpriseTestIntent,'checkoutSessionId'>){
 if(saved.requestKey!==expected.requestKey||saved.organizationId!==expected.organizationId||
    saved.quoteId!==expected.quoteId||saved.quoteRevision!==expected.quoteRevision||
    saved.actorId!==expected.actorId||saved.priceId!==expected.priceId||
    saved.seatCount!==expected.seatCount||saved.expectedAnnualCents!==expected.expectedAnnualCents)
   throw Error('TEST_INTENT_IDEMPOTENCY_CONFLICT');
}

/**
 * Reserve durable evidence BEFORE invoking Stripe. A replay of request_key
 * can reuse the same Stripe idempotency key, never altering the initial scope.
 */
export async function reserveEnterpriseTestIntent(args:Omit<EnterpriseTestIntent,'checkoutSessionId'|'expiresAt'>):Promise<EnterpriseTestIntent>{
 const admin=createAdminSupabase();
 const {data:created,error}=await admin.from('enterprise_modular_test_checkout_intents')
  .insert({
   request_key:args.requestKey,organization_id:args.organizationId,
   quote_id:args.quoteId,quote_revision:args.quoteRevision,
   created_by:args.actorId,stripe_price_id:args.priceId,
   seat_count:args.seatCount,expected_total_cents:args.expectedAnnualCents,
   currency:'mxn',expires_at:new Date(Date.now()+1800_000).toISOString()
  }).select(fields).maybeSingle();
 if(error&&error.code!=='23505')throw Error('TEST_INTENT_STORAGE_UNAVAILABLE');
 if(created){
  const found=safeEnterpriseTestIntent(created as IntentRow);
  assertIntentMatch(found,{...args,expiresAt:found.expiresAt});
  return found;
 }
 const {data:existing,error:readError}=await admin.from('enterprise_modular_test_checkout_intents')
  .select(fields).eq('request_key',args.requestKey).maybeSingle();
 if(readError||!existing)throw Error('TEST_INTENT_STORAGE_UNAVAILABLE');
 const found=safeEnterpriseTestIntent(existing as IntentRow);
 assertIntentMatch(found,{...args,expiresAt:found.expiresAt});
 return found;
}

/** Bound session association, created exactly once. */
export async function bindEnterpriseTestSession(args:{
 intent:EnterpriseTestIntent;sessionId:string;
}):Promise<void>{
 if(!/^cs_test_[A-Za-z0-9]+$/.test(args.sessionId))throw Error('TEST_SESSION_ID_INVALID');
 if(args.intent.checkoutSessionId!==null){
  if(args.intent.checkoutSessionId!==args.sessionId)throw Error('TEST_SESSION_ALREADY_BOUND');
  return;
 }
 const admin=createAdminSupabase();
 const {data:written,error}=await admin.from('enterprise_modular_test_checkout_intents')
  .update({checkout_session_id:args.sessionId})
  .eq('request_key',args.intent.requestKey).is('checkout_session_id',null)
  .select('checkout_session_id').maybeSingle();
 if(error)throw Error('TEST_INTENT_BIND_UNAVAILABLE');
 if(written?.checkout_session_id===args.sessionId)return;
 const read=await readEnterpriseTestIntent(args.intent.requestKey);
 if(!read||read.checkoutSessionId!==args.sessionId)throw Error('TEST_INTENT_BIND_CONFLICT');
}

/** Server-side only; a Stripe webhook still requires signed event verification. */
export async function readEnterpriseTestIntent(requestKey:string):Promise<EnterpriseTestIntent|null>{
 if(!isUuid(requestKey))return null;
 const {data,error}=await createAdminSupabase().from('enterprise_modular_test_checkout_intents')
  .select(fields).eq('request_key',requestKey).maybeSingle();
 if(error)throw Error('TEST_INTENT_READ_UNAVAILABLE');
 return data?safeEnterpriseTestIntent(data as IntentRow):null;
}
