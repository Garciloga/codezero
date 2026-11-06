/**
 * Stripe Test Clocks can omit simulated subscriptions from unfiltered list
 * results. Recover ONLY IDs already recorded in the signed QA annual ledger,
 * using a bounded read-only GET by subscription ID.
 * https://docs.stripe.com/billing/testing/test-clocks/api-advanced-usage
 */
export type QaSubscriptionLookupPlan={
 lookupIds:readonly string[];
 truncated:boolean;
 neverMutatesStripe:true;
};
export function planEnterpriseQaSubscriptionLookups(args:{
 listedSubscriptionIds:readonly string[];
 signedAnnualSubscriptionIds:readonly string[];
 maximumReads?:number;
}):QaSubscriptionLookupPlan{
 const cap=args.maximumReads??20;
 if(!Number.isSafeInteger(cap)||cap<1||cap>20||
    !Array.isArray(args.listedSubscriptionIds)||
    !Array.isArray(args.signedAnnualSubscriptionIds)||
    args.listedSubscriptionIds.some(x=>!/^sub_[A-Za-z0-9]+$/.test(x))||
    args.signedAnnualSubscriptionIds.some(x=>!/^sub_[A-Za-z0-9]+$/.test(x)))
  throw Error('QA_SUBSCRIPTION_LOOKUP_INVALID_SCOPE');
 const listed=new Set(args.listedSubscriptionIds);
 // Deduplicate to prevent repeated provider calls. Term ordering is
 // preserved from the DB (paid-through descending), not user input.
 const needed=[...new Set(args.signedAnnualSubscriptionIds)]
  .filter(id=>!listed.has(id));
 return {
  lookupIds:needed.slice(0,cap),
  truncated:needed.length>cap,
  neverMutatesStripe:true
 };
}
