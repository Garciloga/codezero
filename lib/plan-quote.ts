/**
 * Cotizador en MODO SEGURO para el catálogo propuesto Garciloga 360°.
 * Solo simula: nunca crea sesiones de Stripe, nunca escribe contratos.
 * `chargeable` es siempre false mientras los planes sean `proposed`.
 */
import { PROPOSED_PLANS, proposedPlan, type ModuleKey, type ProposedPlanKey } from './plan-layout-catalog.ts';

export const IVA_MX = 0.16;
export type Billing = 'monthly' | 'annual';
export type Quote = {
  plan: ProposedPlanKey; billing: Billing; seats: number; billableSeats: number;
  unitMonthlyCents: number; subtotalCents: number; taxCents: number; totalCents: number;
  periodMonths: 1 | 12; annualSavingsCents: number; chargeable: false; mode: 'simulation';
  terms: string[]; errors: string[];
};

export function quote(planKey: ProposedPlanKey, seats: number, billing: Billing): Quote {
  const p = proposedPlan(planKey);
  const errors: string[] = [];
  if (!p) throw Error(`UNKNOWN_PLAN:${planKey}`);
  if (!Number.isSafeInteger(seats) || seats < 1) errors.push('SEATS_INVALID');
  if (p.maxSeats !== null && seats > p.maxSeats) errors.push('SEATS_ABOVE_PLAN_MAX');
  const paid = p.monthlyCents > 0;
  const billable = p.audience === 'individual' ? 1 : paid ? Math.max(seats, p.minPaidSeats) : 0;
  const unit = billing === 'annual' ? p.annualMonthlyEquivalentCents : p.monthlyCents;
  const months = billing === 'annual' ? 12 : 1;
  const subtotal = unit * billable * months;
  const tax = Math.round(subtotal * IVA_MX);
  const terms = ['Precio aprobado, aún no disponible para cobro (pendiente de certificación).', 'Los contratos vigentes conservan su precio y derechos.'];
  if (p.audience === 'company' && paid) terms.push(`Mínimo ${p.minPaidSeats} seats de pago.`);
  if (billable > seats && seats >= 1) terms.push(`Se cotizan ${billable} seats por mínimo contractual.`);
  return {
    plan: p.key, billing, seats, billableSeats: billable, unitMonthlyCents: unit, subtotalCents: subtotal, taxCents: tax,
    totalCents: subtotal + tax, periodMonths: months,
    annualSavingsCents: billing === 'annual' ? (p.monthlyCents - p.annualMonthlyEquivalentCents) * billable * 12 : 0,
    chargeable: false, mode: 'simulation', terms, errors,
  };
}

/** Plan más conveniente que cubre todos los módulos pedidos (menor costo; empate → menor rango). */
export function recommendPlan(needs: readonly ModuleKey[], seats: number, billing: Billing, audience: 'individual' | 'company' = 'company') {
  const candidates = PROPOSED_PLANS
    .filter(p => p.audience === audience && needs.every(m => p.modules.includes(m)))
    .filter(p => p.maxSeats === null || seats <= p.maxSeats)
    .map(p => ({ plan: p.key, q: quote(p.key, seats, billing), rank: p.rank }))
    .sort((a, b) => a.q.totalCents - b.q.totalCents || a.rank - b.rank);
  return candidates[0] ? { plan: candidates[0].plan, quote: candidates[0].q } : null;
}

/** Prevención de cobro duplicado: mismo plan/ciclo ya vigente o solicitud repetida con la misma clave. */
export function duplicateChargeCheck(
  current: { plan: string; billing: Billing; seats: number; status: string } | null,
  requested: { plan: ProposedPlanKey; billing: Billing; seats: number; idempotencyKey: string },
  seenKeys: ReadonlySet<string>,
): { ok: true; change: 'new' | 'seats_up' | 'seats_down' | 'plan_change' } | { ok: false; reason: 'DUPLICATE_REQUEST' | 'ALREADY_ACTIVE' | 'MISSING_IDEMPOTENCY_KEY' } {
  if (!requested.idempotencyKey) return { ok: false, reason: 'MISSING_IDEMPOTENCY_KEY' };
  if (seenKeys.has(requested.idempotencyKey)) return { ok: false, reason: 'DUPLICATE_REQUEST' };
  const live = current && ['active', 'trialing', 'past_due'].includes(current.status);
  if (!live) return { ok: true, change: 'new' };
  if (current!.plan === requested.plan && current!.billing === requested.billing) {
    if (requested.seats === current!.seats) return { ok: false, reason: 'ALREADY_ACTIVE' };
    return { ok: true, change: requested.seats > current!.seats ? 'seats_up' : 'seats_down' };
  }
  return { ok: true, change: 'plan_change' };
}
