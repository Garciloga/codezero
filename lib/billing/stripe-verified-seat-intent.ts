import {BASE_PRICES} from '../modular-offers.ts';
import {validSeatPrice} from '../seat-policy.ts';
import {planSeatReductionAtRenewal,type PaidTeamPlan,type TaxTreatment} from './renewal-seats.ts';

/**
 * Test-only, side-effect-free adapter between independently verified Stripe
 * snapshots and the renewal planner. Never trust a browser or raw HR event.
 * Live mode, mixed subscriptions and Stripe schedules need separate handling.
 */
export type VerifiedStripeSeatSnapshot={
 livemode:boolean;
 subscriptionId:string;
 customerId:string;
 status:string;
 cancelAtPeriodEnd:boolean;
 pendingUpdate:boolean;
 scheduleId:string|null;
 latestInvoice:{id:string;status:string;subscriptionId:string;customerId:string;paidOutOfBand:boolean}|null;
 items:readonly {id:string;priceId:string;quantity:number;price:{currency:string;unit_amount:number|null;billing_scheme:string;transform_quantity?:unknown;recurring?:{interval:string;interval_count:number;usage_type?:string}|null}}[];
 verifiedAt:string;
 currentRenewalAt:string;
 upcomingInvoiceFinalized:boolean;
 nextUnfinalizedRenewalAt?:string|null;
};
export type SeatOwnership={organizationId:string;requesterId:string;approvedActorId:string;orderSubscriptionId:string;orderCustomerId:string;plan:PaidTeamPlan;contractedSeats:number;orderRequestedSeats:number;occupiedSeats:number;requestId:string};
export type ApprovedStripeTestPriceIds={starter:string;pro:string};
export function verifiedStripeTestSeatReduction(
 snapshot:VerifiedStripeSeatSnapshot,ownership:SeatOwnership,prices:ApprovedStripeTestPriceIds,requestedSeats:number,tax:TaxTreatment={}
){
 if(snapshot.livemode!==false)throw Error('TEST_MODE_ONLY');
 if(ownership.requesterId!==ownership.approvedActorId)throw Error('REQUESTER_NOT_AUTHORIZED');
 if(!snapshot.subscriptionId||snapshot.subscriptionId!==ownership.orderSubscriptionId||
    !snapshot.customerId||snapshot.customerId!==ownership.orderCustomerId)throw Error('SUBSCRIPTION_OWNERSHIP_MISMATCH');
 if(snapshot.status!=='active'||snapshot.cancelAtPeriodEnd)throw Error('SUBSCRIPTION_NOT_RENEWABLE');
 if(snapshot.pendingUpdate||snapshot.scheduleId!==null)throw Error('STRIPE_CHANGE_REQUIRES_RECONCILIATION');
 if(snapshot.items.length!==1)throw Error('COMBINED_ITEMS_REQUIRE_REVIEW');
 const item=snapshot.items[0];
 if(!item?.id?.startsWith('si_')||!Number.isSafeInteger(item.quantity)||item.quantity!==ownership.contractedSeats||
    item.quantity!==ownership.orderRequestedSeats)throw Error('SEAT_QUANTITY_MISMATCH');
 const plan=ownership.plan;
 if(!['starter','pro'].includes(plan))throw Error('UNAPPROVED_PLAN');
 const id=prices[plan];
 if(!/^price_[A-Za-z0-9]+$/.test(id)||item.priceId!==id||!validSeatPrice(item.price,BASE_PRICES[plan]))throw Error('PRICE_NOT_VERIFIED');
 const invoice=snapshot.latestInvoice;
 if(!invoice||!invoice.id.startsWith('in_')||invoice.status!=='paid'||invoice.paidOutOfBand||
    invoice.subscriptionId!==snapshot.subscriptionId||invoice.customerId!==snapshot.customerId)throw Error('PAID_INVOICE_NOT_VERIFIED');
 return planSeatReductionAtRenewal({
  organizationId:ownership.organizationId,subscriptionId:snapshot.subscriptionId,requestId:ownership.requestId,plan,
  contractedSeats:item.quantity,occupiedSeats:ownership.occupiedSeats,requestedSeats,
  snapshotVerifiedAt:snapshot.verifiedAt,currentRenewalAt:snapshot.currentRenewalAt,
  upcomingInvoiceFinalized:snapshot.upcomingInvoiceFinalized,
  nextUnfinalizedRenewalAt:snapshot.nextUnfinalizedRenewalAt,paymentPending:false
 },tax);
}
