/**
 * Garciloga Enterprise Modular — proposal V0.1 (2026-11-05).
 *
 * Commercial simulation ONLY. NOT approved pricing, not an access-control
 * source, not a Stripe price, not a migration and not a checkout switch.
 * The operative contract remains lib/commercial-catalog.ts and server/RLS.
 *
 * MXN cents per SEAT per month, annual prepay; amounts exclude IVA.
 */
export const ENTERPRISE_PROPOSAL_VERSION = "enterprise-modular-proposal-2026-11-05";
export const ENTERPRISE_PROPOSAL_STATUS = "draft_owner_approval_required" as const;
export const ENTERPRISE_MIN_SEATS = 5;
export const ENTERPRISE_ANNUAL_MONTHS = 12;
export const ENTERPRISE_FULL_CAP_CENTS = 8000;

export const ENTERPRISE_BASE_PLANS = [
  {key:"essential",name:"Essential",monthlySeatCents:2000},
  {key:"growth",name:"Growth",monthlySeatCents:3000},
  {key:"enterprise",name:"Enterprise Base",monthlySeatCents:4000},
] as const;
export type EnterpriseBaseKey = (typeof ENTERPRISE_BASE_PLANS)[number]["key"];

export const ENTERPRISE_MODULES = [
  {key:"prisma_intelligence",name:"Prisma Intelligence",monthlySeatCents:1500},
  {key:"workforce_pro",name:"Workforce Pro",monthlySeatCents:1000},
  {key:"talent_development",name:"Talent & Development",monthlySeatCents:1000},
  {key:"harkat_commercial",name:"Harkat Commercial",monthlySeatCents:1000},
  {key:"finance_pro",name:"Finance Pro",monthlySeatCents:1000},
  {key:"nara_copilot",name:"Nara Copilot",monthlySeatCents:1500},
] as const;
export type EnterpriseModuleKey = (typeof ENTERPRISE_MODULES)[number]["key"];

export const ENTERPRISE_BUNDLES = [
  {key:"workforce",name:"Workforce Bundle",monthlySeatCents:4800,modules:["workforce_pro"]},
  {key:"people_growth",name:"People & Growth",monthlySeatCents:5800,modules:["prisma_intelligence","talent_development"]},
  {key:"business_360",name:"Business 360",monthlySeatCents:6800,modules:["workforce_pro","talent_development","harkat_commercial","finance_pro"]},
  {key:"complete",name:"Garciloga Complete",monthlySeatCents:8000,modules:["prisma_intelligence","workforce_pro","talent_development","harkat_commercial","finance_pro","nara_copilot"]},
] as const satisfies readonly {key:string;name:string;monthlySeatCents:number;modules:readonly EnterpriseModuleKey[]}[];
export type EnterpriseBundleKey = (typeof ENTERPRISE_BUNDLES)[number]["key"];

export type EnterpriseQuoteRequest = {
  seats:number;
  base:EnterpriseBaseKey;
  modules?:readonly EnterpriseModuleKey[];
  bundle?:EnterpriseBundleKey|null;
};
export type EnterpriseQuote = {
  proposalVersion:string;
  status:typeof ENTERPRISE_PROPOSAL_STATUS;
  currency:"MXN";
  billingInterval:"year";
  seats:number;
  base:EnterpriseBaseKey;
  moduleKeys:EnterpriseModuleKey[];
  bundle:EnterpriseBundleKey|null;
  // Equivalent monthly totals are informational; only annual prepay is proposed.
  monthlyPerSeatCents:number;
  monthlyEquivalentCents:number;
  annualPrepayCents:number;
  excludesTax:true;
  requiresOwnerApproval:true;
  grantsEntitlements:false;
};

const unique = <T>(arr:readonly T[])=> [...new Set(arr)];
/**
 * Pure, fail-closed proposal calculator. It cannot create a payment or grant access.
 *
 * Bundle pricing is a total seat price, NOT an add-on to the base. A bundle
 * may only be combined with Enterprise Base. Supplemental modules outside
 * a bundle are additive, with the 80 MXN cap restricted to this catalog.
 * External metered services, headhunting and talent on-demand are excluded.
 */
export function quoteEnterpriseProposal(request:EnterpriseQuoteRequest):EnterpriseQuote {
  if(!Number.isSafeInteger(request.seats)||request.seats<ENTERPRISE_MIN_SEATS)
    throw new Error("MIN_FIVE_SEATS");
  const base=ENTERPRISE_BASE_PLANS.find(p=>p.key===request.base);
  if(!base)throw new Error("UNKNOWN_BASE");
  const bundle=request.bundle?ENTERPRISE_BUNDLES.find(b=>b.key===request.bundle):null;
  if(request.bundle&&!bundle)throw new Error("UNKNOWN_BUNDLE");
  if(bundle&&request.base!=="enterprise")throw new Error("BUNDLE_REQUIRES_ENTERPRISE");
  const keys=unique(request.modules??[]);
  for(const key of keys)if(!ENTERPRISE_MODULES.some(m=>m.key===key))throw new Error("UNKNOWN_MODULE");
  if(keys.length&&request.base!=="enterprise")throw new Error("MODULES_REQUIRE_ENTERPRISE");
  const covered=new Set<string>(bundle?.modules??[]);
  const extra=keys.filter(key=>!covered.has(key));
  const extraCents=extra.reduce((sum,key)=>sum+ENTERPRISE_MODULES.find(m=>m.key===key)!.monthlySeatCents,0);
  const raw=(bundle?.monthlySeatCents??base.monthlySeatCents)+extraCents;
  const monthlyPerSeatCents=Math.min(ENTERPRISE_FULL_CAP_CENTS,raw);
  const monthlyEquivalentCents=monthlyPerSeatCents*request.seats;
  if(!Number.isSafeInteger(monthlyEquivalentCents)||!Number.isSafeInteger(monthlyEquivalentCents*ENTERPRISE_ANNUAL_MONTHS))
    throw new Error("AMOUNT_OVERFLOW");
  return {
    proposalVersion:ENTERPRISE_PROPOSAL_VERSION,
    status:ENTERPRISE_PROPOSAL_STATUS,
    currency:"MXN",billingInterval:"year",seats:request.seats,base:request.base,
    moduleKeys:unique([...(bundle?.modules??[]),...keys]),
    bundle:bundle?.key??null,
    monthlyPerSeatCents,monthlyEquivalentCents,
    annualPrepayCents:monthlyEquivalentCents*ENTERPRISE_ANNUAL_MONTHS,
    excludesTax:true,requiresOwnerApproval:true,grantsEntitlements:false
  };
}

/** RH-first commercial candidate. This is a quote, never an access or payment gate.
 * Owner requested monthly billing on 2026-11-16. Reuses only the existing
 * Workforce unit-amount reference, never an annual Stripe Price or prepayment; Clock In and Time Tracking share
 * one scope and must not be billed as two independent modules. Existing contracts
 * need reconciliation rather than silently adding a new subscription.
 */
export const RH_COMMERCIAL_SCOPE = {
  clockInAndTimeTracking: {route:'/asistencia', separatelyBillable:false},
  schedules: {route:'/asistencia/configuracion', separatelyBillable:false},
  timeOff: {route:'/time-off', separatelyBillable:false},
  documents: {route:'/documentos', separatelyBillable:false, preservesExistingFreeRights:true},
  simpleSignature: {route:'/documentos/firmas', separatelyBillable:false},
  onboarding: {route:'/teams/[organizationId]/onboarding', separatelyBillable:false},
  offboarding: {route:'/offboarding', separatelyBillable:false},
} as const;
export const RH_COMMERCIAL_EXCLUSIONS = [
  'payroll','advanced_signature','nom151','automatic_labor_reform',
  'harkat_customer_crm','internal_finance','autonomous_nara','talent_on_demand',
] as const;
export function quoteRhCommercialCandidate(input:{seats:number;hasExistingContract?:boolean}) {
  if(input.hasExistingContract)throw Error('CONTRACT_RECONCILIATION_REQUIRED');
  const quote=quoteEnterpriseProposal({seats:input.seats,base:'enterprise',bundle:'workforce'});
  const {annualPrepayCents: _annualPrepay, billingInterval: _annualInterval, ...reference}=quote;
  return {...reference,billingInterval:'month' as const,monthlyRecurringCents:quote.monthlyEquivalentCents,
    stripePriceId:null,commercialScope:RH_COMMERCIAL_SCOPE,exclusions:RH_COMMERCIAL_EXCLUSIONS,
    standaloneModulePrices:null,checkoutEnabled:false as const,
    approvalStatus:'monthly_terms_selected_certification_pending' as const,
    entitlementCertificationRequired:true as const,
    preservesExistingFreeRights:true as const};
}
