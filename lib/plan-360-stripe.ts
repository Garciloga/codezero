/**
 * Especificación de precios Stripe para los planes Garciloga 360° aprobados (OWNER-APPROVAL-2026-11-20).
 * Puro y sin red: lo usan el script de Test Mode y el checkout de prueba.
 * Anual = equivalente mensual × 12, cobrado una vez al año por seat. Montos en centavos MXN, IVA aparte.
 */
import type { ProposedPlan, ProposedPlanKey } from './plan-layout-catalog.ts';

export type Interval = 'month' | 'year';
export type PriceSpec = {
  plan: ProposedPlanKey; name: string; interval: Interval; billing: 'monthly' | 'annual';
  unitAmount: number; minSeats: number; approvalRef: string;
};
export const garciloga360LookupKey = (plan: ProposedPlanKey, interval: Interval) => `gc360_${plan}_${interval}`;

/** Solo planes de pago; Free y Free Empresa nunca crean precios. */
export function garciloga360PriceSpecs(plans: readonly ProposedPlan[]): PriceSpec[] {
  return plans.filter(p => p.monthlyCents > 0).flatMap(p => [
    { plan: p.key, name: p.name, interval: 'month' as const, billing: 'monthly' as const, unitAmount: p.monthlyCents, minSeats: p.audience === 'company' ? p.minPaidSeats : 1, approvalRef: p.approval.ref },
    { plan: p.key, name: p.name, interval: 'year' as const, billing: 'annual' as const, unitAmount: p.annualMonthlyEquivalentCents * 12, minSeats: p.audience === 'company' ? p.minPaidSeats : 1, approvalRef: p.approval.ref },
  ]);
}
