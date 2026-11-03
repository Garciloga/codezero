/** Proposed catalog, NOT an entitlement. Only a verified signed contract enables it. */
export const COMMERCIAL_PROPOSALS = {
  Essential: {
    feeBps: 1200,
    minimumFeeCents: 1800000,
    days: 30,
    maxReplacements: 1,
  },
  Professional: {
    feeBps: 1800,
    minimumFeeCents: 3000000,
    days: 60,
    maxReplacements: 1,
  },
  Executive: {
    feeBps: 2500,
    minimumFeeCents: 6000000,
    days: 90,
    maxReplacements: 1,
  },
} as const;
export type ServicePlan = keyof typeof COMMERCIAL_PROPOSALS;
export interface ServiceContract {
  plan: ServicePlan;
  signedReference: string;
  verifiedBy: string;
  days: number;
  maxReplacements: number;
  feeBps: number;
  minimumFeeCents: number;
  paidOnTime: boolean;
  eligibleReasons: string[];
  exclusions: string[];
}
export function placementFee(
  monthlyCents: number,
  contract: Pick<ServiceContract, 'feeBps' | 'minimumFeeCents'>,
) {
  if (
    !Number.isSafeInteger(monthlyCents) ||
    monthlyCents < 1 ||
    !Number.isInteger(contract.feeBps) ||
    contract.feeBps < 0 ||
    contract.feeBps > 10000 ||
    !Number.isSafeInteger(contract.minimumFeeCents) ||
    contract.minimumFeeCents < 0
  )
    throw Error('TALENT_INVALID_INPUT');
  const fee = Math.max(
    Math.ceil((monthlyCents * 12 * contract.feeBps) / 10000),
    contract.minimumFeeCents,
  );
  if (!Number.isSafeInteger(fee)) throw Error('TALENT_INVALID_INPUT');
  return fee;
}
