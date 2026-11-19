/**
 * Contexto de plan para el compositor, derivado SOLO de filas leídas con la sesión
 * del usuario (RLS). Función pura: el lector de servidor está en plan-layout-server.ts.
 * Error de lectura ⇒ 'unverified' (nunca Free). Sin plan reconocido ⇒ plan=null,
 * que conserva todos los destinos autorizados (derechos vigentes).
 */
import type { ContractVerification } from './plan-layout-composer.ts';
import type { LegacyPlanKey } from './plan-layout-catalog.ts';

export type EntitlementRow = { entitlement_key: string; seat_limit: number; valid_until: string; active: boolean };
export type SeatRow = { entitlement_key: string; user_id: string };
export type PlanLayoutServerContext = {
  plan: LegacyPlanKey | null; contract: ContractVerification; entitlements: string[];
  seats: { purchased: number; assigned: number; userHasSeat: boolean };
};
const PLAN_PRIORITY: [string, LegacyPlanKey][] = [['plan_enterprise', 'enterprise'], ['plan_pro', 'pro'], ['plan_starter', 'starter']];

export function planContextFromRows(
  rows: readonly EntitlementRow[] | null, seatRows: readonly SeatRow[] | null, userId: string, failed: boolean, now = Date.now(),
): PlanLayoutServerContext {
  if (failed || !rows) return { plan: null, contract: 'unverified', entitlements: [], seats: { purchased: 0, assigned: 0, userHasSeat: true } };
  const live = rows.filter(r => r.active && Number.isFinite(Date.parse(r.valid_until)) && Date.parse(r.valid_until) > now);
  const keys = new Set(live.map(r => r.entitlement_key));
  const plan = PLAN_PRIORITY.find(([k]) => keys.has(k))?.[1] ?? null;
  const seatLimited = live.filter(r => r.seat_limit > 0);
  const planRow = plan ? live.find(r => r.entitlement_key === `plan_${plan}`) : undefined;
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
