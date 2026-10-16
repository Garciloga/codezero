/**
 * Billing-only, side-effect-free retry policy for Stripe event claims.
 * The existing route is NOT changed by this file; the eventual endpoint must
 * enforce unique constraints and a transactional compare-and-swap in SQL.
 */
export type BillingWebhookEventState={
 eventId:string;
 status:'processed'|'processing'|'failed';
 attempts:number;
 updatedAt:string|null;
};
export type ClaimDecision=
 | {kind:'ack_processed';httpStatus:200}
 | {kind:'claim_new';httpStatus:null;requiresUniqueInsert:true}
 | {kind:'reclaim';httpStatus:null;expectedStatus:'failed'|'processing';expectedAttempts:number;expectedUpdatedAt:string|null;requiresCompareAndSwap:true}
 | {kind:'retry_later';httpStatus:503;retryAfterSeconds:number;requiresManualReview:boolean}
 | {kind:'reject_invalid';httpStatus:400};
const EVENT_ID=/^evt_[A-Za-z0-9_]{4,200}$/;
const MAX_ATTEMPTS=20;
const ACTIVE_LEASE_MS=5*60*1000;
function validTimestamp(raw:string|null){
 if(!raw||typeof raw!=='string')return null;
 const time=Date.parse(raw);
 if(!Number.isFinite(time)||new Date(time).toISOString()!==raw)return null;
 return time;
}
export function decideStripeTestWebhookClaim(eventId:string,current:BillingWebhookEventState|null,nowIso:string):ClaimDecision{
 if(!EVENT_ID.test(eventId))return {kind:'reject_invalid',httpStatus:400};
 const now=validTimestamp(nowIso);
 if(now===null)return {kind:'retry_later',httpStatus:503,retryAfterSeconds:60,requiresManualReview:true};
 if(current===null)return {kind:'claim_new',httpStatus:null,requiresUniqueInsert:true};
 if(current.eventId!==eventId||!['processed','processing','failed'].includes(current.status)||
    !Number.isSafeInteger(current.attempts)||current.attempts<1){
  return {kind:'retry_later',httpStatus:503,retryAfterSeconds:60,requiresManualReview:true};
 }
 if(current.status==='processed')return {kind:'ack_processed',httpStatus:200};
 if(current.attempts>=MAX_ATTEMPTS)return {kind:'retry_later',httpStatus:503,retryAfterSeconds:3600,requiresManualReview:true};
 const updated=validTimestamp(current.updatedAt);
 if(updated===null||updated>now)return {kind:'retry_later',httpStatus:503,retryAfterSeconds:60,requiresManualReview:true};
 if(current.status==='processing'&&now-updated<ACTIVE_LEASE_MS){
  return {kind:'retry_later',httpStatus:503,retryAfterSeconds:Math.max(1,Math.ceil((ACTIVE_LEASE_MS-(now-updated))/1000)),requiresManualReview:false};
 }
 return {kind:'reclaim',httpStatus:null,expectedStatus:current.status,expectedAttempts:current.attempts,expectedUpdatedAt:current.updatedAt,requiresCompareAndSwap:true};
}
