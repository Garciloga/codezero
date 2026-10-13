export function classifySubscription(items:{price:{id:string}}[],base:Record<string,string|undefined>,tutor:ReadonlySet<string>){
 const plans=new Set(items.map(item=>base[item.price.id]).filter(Boolean));
 const tutorItem=items.find(item=>tutor.has(item.price.id));
 return{basePlan:plans.size===1?[...plans][0]:null,ambiguousBase:plans.size>1,legacyTutor:plans.size===0&&!!tutorItem,tutorItem};
}

/** Checkout metadata is a claim, never authority to grant a paid tier.
 * Only the subscription's real Stripe price IDs may confirm it.
 */
export function verifiedCheckoutPlan(
  claimedPlan: unknown,
  items: {price:{id:string}}[],
  base: Record<string,string|undefined>,
  tutor: ReadonlySet<string>
): "starter" | "pro" | "enterprise" | null {
  if (claimedPlan !== "starter" && claimedPlan !== "pro" && claimedPlan !== "enterprise") return null;
  const actual = classifySubscription(items, base, tutor);
  return !actual.ambiguousBase && actual.basePlan === claimedPlan ? claimedPlan : null;
}
