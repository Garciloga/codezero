/**
 * Contexto de plan para el compositor, derivado SOLO de filas leídas con la sesión
 * del usuario (RLS). Función pura: el lector de servidor está en plan-layout-server.ts.
 * Error de lectura ⇒ 'unverified' (nunca Free). Sin plan reconocido ⇒ plan=null,
 * que conserva todos los destinos autorizados (derechos vigentes).
 */
import type { ContractVerification } from './plan-layout-composer.ts';
import { isProposedPlanKey, type LegacyPlanKey, type ProposedPlanKey } from './plan-layout-catalog.ts';

export type EntitlementRow = { entitlement_key: string; seat_limit: number; valid_until: string; active: boolean; sources?: string[] | null };
export type SeatRow = { entitlement_key: string; user_id: string };
export type PlanLayoutServerContext = {
  plan: LegacyPlanKey | ProposedPlanKey | null; contract: ContractVerification; entitlements: string[];
  seats: { purchased: number; assigned: number; userHasSeat: boolean };
};
/** plan_name de organization_contracts (catálogo en BD) → clave del catálogo de distribución. */
const PLAN360_FROM_CONTRACT: Record<string, ProposedPlanKey> = { empresa_free: 'company_free', core: 'core', workforce: 'workforce', growth: 'growth', complete: 'complete_360' };
const PLAN_PRIORITY: [string, LegacyPlanKey][] = [['plan_enterprise', 'enterprise'], ['plan_pro', 'pro'], ['plan_starter', 'starter']];

export function planContextFromRows(
  rows: readonly EntitlementRow[] | null, seatRows: readonly SeatRow[] | null, userId: string, failed: boolean, now = Date.now(),
): PlanLayoutServerContext {
  if (failed || !rows) return { plan: null, contract: 'unverified', entitlements: [], seats: { purchased: 0, assigned: 0, userHasSeat: true } };
  const live = rows.filter(r => r.active && Number.isFinite(Date.parse(r.valid_until)) && Date.parse(r.valid_until) > now);
  const keys = new Set(live.map(r => r.entitlement_key));
  // Planes Garciloga 360° (PR #747): commercial_recompute_entitlements marca cada derecho del plan con
  // el origen 'plan:<plan_name>' de organization_contracts. Lo leen los miembros con RLS.
  const plan360 = live.flatMap(r => r.sources ?? []).map(src => PLAN360_FROM_CONTRACT[src.replace(/^plan:/, '')] ?? null)
    .find((k): k is ProposedPlanKey => !!k && isProposedPlanKey(k)) ?? null;
  const plan = plan360 ?? PLAN_PRIORITY.find(([k]) => keys.has(k))?.[1] ?? null;
  const seatLimited = live.filter(r => r.seat_limit > 0);
  // Los planes 360° se contratan por empresa (seat_limit 0): solo un plan base vigente con seats exige seat.
  const planRow = plan && !plan360 ? live.find(r => r.entitlement_key === `plan_${plan}`) : undefined;
  const mine = new Set((seatRows ?? []).filter(s => s.user_id === userId).map(s => s.entitlement_key));
  return {
    plan, contract: 'verified', entitlements: [...keys].sort(),
    seats: {
      purchased: Math.max(0, ...seatLimited.map(r => r.seat_limit)),
      // Con RLS un empleado solo ve sus propias filas: es el conteo visible, no el total de la empresa.
      assigned: (seatRows ?? []).length,
      // Solo el derecho del plan base decide el seat de la persona; un complemento por seat
      // (p. ej. technical_teams) nunca oculta el resto del menú.
      userHasSeat: !planRow || planRow.seat_limit === 0 || mine.has(planRow.entitlement_key),
    },
  };
}
