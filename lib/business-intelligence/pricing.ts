/** Proposal-only quote calculator. Not a source of truth for Stripe, invoices, payments or entitlements. MXN cents. */
export const BUSINESS_MODULE_PRICES = {
  handoff: 19900, operations: 34900, knowledge: 19900, team_pulse: 24900,
  onboarding: 19900, coverage: 19900, quality: 34900, customer_health: 34900,
  talent_match: 24900, process_intelligence: 34900, voice: 24900,
} as const;
export type BusinessModule = keyof typeof BUSINESS_MODULE_PRICES;
export type BusinessTier = 'base' | 'select' | 'growth' | 'enterprise';
export const BUSINESS_TIERS = {
  base: {monthlyCents:39900, includedSeats:5, includedModules:0},
  select: {monthlyCents:89900, includedSeats:5, includedModules:2},
  growth: {monthlyCents:189900, includedSeats:15, includedModules:6},
  enterprise: {monthlyCents:349900, includedSeats:25, includedModules:11},
} as const;
export type BusinessQuote = {
  tier: BusinessTier; currency: 'MXN'; seats: number; modules: readonly BusinessModule[];
  baseMonthlyCents: number; extraSeatMonthlyCents: number; extraModuleMonthlyCents: number;
  totalMonthlyCents: number; estimated: true;
};
const allModules = Object.keys(BUSINESS_MODULE_PRICES) as BusinessModule[];
/** Preview only: future authorized billing APIs must validate server-side, then use actual Stripe prices. */
export function quoteBusinessSubscription(input: { tier: BusinessTier; seats: number; modules?: readonly string[] }): BusinessQuote {
  if (!Object.prototype.hasOwnProperty.call(BUSINESS_TIERS, input.tier)) throw new Error('BUSINESS_UNKNOWN_TIER');
  if (!Number.isSafeInteger(input.seats) || input.seats < 1 || input.seats > 10000) throw new Error('BUSINESS_INVALID_SEATS');
  const requested = input.modules ?? [];
  if (!Array.isArray(requested) || requested.length > allModules.length) throw new Error('BUSINESS_INVALID_MODULES');
  if (new Set(requested).size !== requested.length || requested.some(m => !Object.prototype.hasOwnProperty.call(BUSINESS_MODULE_PRICES,m))) throw new Error('BUSINESS_INVALID_MODULES');
  const tier = BUSINESS_TIERS[input.tier];
  const modules = input.tier === 'enterprise' ? allModules : requested as BusinessModule[];
  // Apply included module allowance to the most expensive requested modules first.
  const prices = modules.map(key => BUSINESS_MODULE_PRICES[key]).sort((a,b) => b-a);
  const extraModuleMonthlyCents = prices.slice(tier.includedModules).reduce((sum,price) => sum+price,0);
  const extraSeatMonthlyCents = Math.max(0,input.seats-tier.includedSeats)*4900;
  return {
    tier: input.tier, currency:'MXN', seats:input.seats, modules:[...modules],
    baseMonthlyCents:tier.monthlyCents, extraSeatMonthlyCents, extraModuleMonthlyCents,
    totalMonthlyCents:tier.monthlyCents+extraSeatMonthlyCents+extraModuleMonthlyCents, estimated:true,
  };
}
