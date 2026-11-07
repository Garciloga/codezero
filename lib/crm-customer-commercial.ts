/** Read-only Harkat Customer 360 commercial evidence.
 * Platform owner view; no Stripe calls, billing mutations, or guessed revenue.
 * Source-of-truth distinctions: internal contract, module entitlement, live subscription,
 * and immutable live Stripe paid receipt with granted entitlements. */
export type CustomerContract = {plan_name:string;seat_limit:number;active:boolean;valid_until:string|null};
export type CustomerModuleEntitlement = {entitlement_key:string;active:boolean;seat_limit:number|null;valid_until:string|null;sources:string[]|null};
export type CustomerModuleSubscription = {module_key:string;status:string;quantity:number;current_period_end:string|null;cancel_at_period_end:boolean;livemode:boolean};
export type CustomerLiveReceipt = {
 stripe_invoice_id:string;amount_paid_cents:number;currency:string;received_at:string;
 livemode:boolean;entitlements_granted:boolean;paid_period_end:string|null;
};
export type ContractHealth = 'unknown'|'inactive'|'expired'|'due_soon'|'active';
export type CustomerCommercialSummary = {
 contractHealth:ContractHealth;
 contractDaysLeft:number|null;
 contractedSeats:number|null;assignedSeats:number|null;enabledMembers:number|null;
 availableSeats:number|null;overallocatedSeats:number|null;
 enabledModules:CustomerModuleEntitlement[];
 liveModuleSubscriptions:CustomerModuleSubscription[];
 latestLivePaidReceipt:CustomerLiveReceipt|null;
 qualifyingLiveReceiptsShown:number;
 hasPaymentEvidence:boolean;
 partial:true;
};

export function customerCommercialSummary(input:{
 contract:CustomerContract|null; assignedSeats:number|null;enabledMembers:number|null;
 entitlements:CustomerModuleEntitlement[];subscriptions:CustomerModuleSubscription[];
 receipts:CustomerLiveReceipt[];now?:number;
}):CustomerCommercialSummary{
 const {contract,assignedSeats,enabledMembers,entitlements,subscriptions,receipts}=input;
 const now=input.now??Date.now();
 const contractDate=contract?.valid_until?Date.parse(contract.valid_until):Number.NaN;
 const contractDaysLeft=Number.isFinite(contractDate)?Math.ceil((contractDate-now)/86400000):null;
 const contractHealth:ContractHealth=!contract?'unknown':
  !contract.active?'inactive':
  contractDaysLeft===null?'unknown':
  contractDaysLeft<0?'expired':
  contractDaysLeft<=30?'due_soon':'active';
 const contractedSeats=contract&&Number.isInteger(contract.seat_limit)&&contract.seat_limit>=0?contract.seat_limit:null;
 const validAssigned=assignedSeats!==null&&Number.isInteger(assignedSeats)&&assignedSeats>=0?assignedSeats:null;
 const validEnabled=enabledMembers!==null&&Number.isInteger(enabledMembers)&&enabledMembers>=0?enabledMembers:null;
 const rawAvailable=contractedSeats===null||validAssigned===null?null:contractedSeats-validAssigned;
 const enabledModules=entitlements
  .filter(e=>e.active&&(!e.valid_until||(Number.isFinite(Date.parse(e.valid_until))&&Date.parse(e.valid_until)>=now)))
  .sort((a,b)=>a.entitlement_key.localeCompare(b.entitlement_key,'es'));
 const liveModuleSubscriptions=subscriptions
  .filter(s=>s.livemode&&Boolean(s.module_key))
  .sort((a,b)=>a.module_key.localeCompare(b.module_key,'es'));
 const qualifying=receipts.filter(r=>r.livemode&&r.entitlements_granted&&
  typeof r.stripe_invoice_id==='string'&&r.stripe_invoice_id.length>0&&
  typeof r.amount_paid_cents==='number'&&Number.isInteger(r.amount_paid_cents)&&r.amount_paid_cents>0&&
  Number.isFinite(Date.parse(r.received_at))&&typeof r.currency==='string');
 const distinct=[...new Map(qualifying.map(r=>[r.stripe_invoice_id,r])).values()]
  .sort((a,b)=>Date.parse(b.received_at)-Date.parse(a.received_at));
 return {
  contractHealth,contractDaysLeft,contractedSeats,assignedSeats:validAssigned,enabledMembers:validEnabled,
  availableSeats:rawAvailable===null?null:Math.max(0,rawAvailable),
  overallocatedSeats:rawAvailable===null?null:Math.max(0,-rawAvailable),
  enabledModules,liveModuleSubscriptions,
  latestLivePaidReceipt:distinct[0]??null,
  qualifyingLiveReceiptsShown:distinct.length,
  hasPaymentEvidence:distinct.length>0,partial:true,
 };
}
