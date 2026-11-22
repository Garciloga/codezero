/**
 * Garciloga 360° — catálogo comercial PROPUESTO v2 (2026-11-19).
 *
 * ESTADO: PRECIOS APROBADOS por el propietario el 2026-11-20 (OWNER-APPROVAL-2026-11-20),
 * PENDIENTES DE CERTIFICACIÓN. Ningún precio de este archivo es cobrable todavía:
 * `authorizedForCharge` es literal `false` y el cotizador lo marca como simulación.
 * Los contratos y precios vigentes siguen en lib/commercial-catalog.ts.
 * Fuente: docs/commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md (PR #742).
 *
 * No concede derechos: el acceso real se decide en servidor/RLS
 * (organization_module_entitlements, organization_contracts).
 */
export const PLAN_LAYOUT_CATALOG_VERSION = 'garciloga-360-proposal-2026-11-19' as const;

export type Audience = 'individual' | 'company';
export type ProposedPlanKey =
  | 'personal_free' | 'personal_aprende' | 'personal_profesional'
  | 'company_free' | 'core' | 'workforce' | 'growth' | 'complete_360';
/** Planes con contrato vigente hoy (lib/commercial-catalog.ts#BaseKey). Se conservan tal cual. */
export type LegacyPlanKey = 'free' | 'starter' | 'pro' | 'enterprise';
export type PlanKey = ProposedPlanKey | LegacyPlanKey;

/** Módulos de distribución. `screening` aún no tiene pantallas (PR #742: sin UI). */
export type ModuleKey =
  | 'home' | 'people' | 'clockin' | 'timeoff' | 'evaluations' | 'prisma'
  | 'academy' | 'growth' | 'skills' | 'screening' | 'analytics' | 'talent'
  | 'help' | 'myplan' | 'settings';

export type ProposedPlan = {
  key: ProposedPlanKey; audience: Audience; name: string; rank: number;
  /** MXN centavos. Individual: por persona. Empresa: por seat. */
  monthlyCents: number; annualMonthlyEquivalentCents: number;
  minPaidSeats: number; maxSeats: number | null;
  modules: readonly ModuleKey[];
  /** Orden propuesto del menú operativo y del Inicio. */
  order: readonly ModuleKey[];
  homeVariant: 'basic' | 'operational' | 'development' | 'center360' | 'learner';
  /** El propietario aprobó la propuesta de precios; los cobros siguen deshabilitados hasta completar las pruebas y la configuración de Stripe. */
  status: 'approved_pending_certification'; authorizedForCharge: false;
  approval: typeof APPROVAL;
};

/** Aprobación del propietario (20-nov-2026). No activa cobros ni planes: ver proposedPlansActive. */
const APPROVAL = Object.freeze({ ref: 'OWNER-APPROVAL-2026-11-20', date: '2026-11-20', scope: 'commercial_prices' } as const);
const ALWAYS: readonly ModuleKey[] = ['home', 'help', 'myplan', 'settings'];
const p = (x: Omit<ProposedPlan, 'status' | 'authorizedForCharge' | 'approval'>): ProposedPlan =>
  Object.freeze({ ...x, modules: Object.freeze([...new Set([...ALWAYS, ...x.modules])]), order: Object.freeze(x.order), status: 'approved_pending_certification', authorizedForCharge: false, approval: APPROVAL });

const CORE_M: ModuleKey[] = ['people', 'timeoff', 'clockin', 'evaluations', 'prisma'];
const GROWTH_M: ModuleKey[] = [...CORE_M, 'academy', 'growth', 'skills', 'screening', 'analytics', 'talent'];

export const PROPOSED_PLANS: readonly ProposedPlan[] = Object.freeze([
  p({ key: 'personal_free', audience: 'individual', name: 'Free', rank: 0, monthlyCents: 0, annualMonthlyEquivalentCents: 0, minPaidSeats: 1, maxSeats: 1, modules: ['academy'], order: ['home', 'academy', 'help', 'myplan'], homeVariant: 'learner' }),
  p({ key: 'personal_aprende', audience: 'individual', name: 'Aprende', rank: 1, monthlyCents: 3900, annualMonthlyEquivalentCents: 2900, minPaidSeats: 1, maxSeats: 1, modules: ['academy', 'prisma', 'skills', 'growth'], order: ['home', 'academy', 'prisma', 'skills', 'growth', 'help', 'myplan'], homeVariant: 'learner' }),
  p({ key: 'personal_profesional', audience: 'individual', name: 'Profesional', rank: 2, monthlyCents: 7900, annualMonthlyEquivalentCents: 5900, minPaidSeats: 1, maxSeats: 1, modules: ['academy', 'prisma', 'skills', 'growth', 'analytics'], order: ['home', 'academy', 'prisma', 'skills', 'growth', 'analytics', 'help', 'myplan'], homeVariant: 'learner' }),
  p({ key: 'company_free', audience: 'company', name: 'Free Empresa', rank: 0, monthlyCents: 0, annualMonthlyEquivalentCents: 0, minPaidSeats: 0, maxSeats: 5, modules: ['people', 'clockin', 'timeoff'], order: ['home', 'people', 'clockin', 'timeoff', 'help', 'myplan'], homeVariant: 'basic' }),
  p({ key: 'core', audience: 'company', name: 'Core', rank: 1, monthlyCents: 2500, annualMonthlyEquivalentCents: 1900, minPaidSeats: 5, maxSeats: null, modules: CORE_M, order: ['home', 'people', 'timeoff', 'clockin', 'evaluations', 'prisma', 'help', 'myplan'], homeVariant: 'basic' }),
  p({ key: 'workforce', audience: 'company', name: 'Workforce', rank: 2, monthlyCents: 3900, annualMonthlyEquivalentCents: 2900, minPaidSeats: 5, maxSeats: null, modules: CORE_M, order: ['home', 'clockin', 'timeoff', 'people', 'evaluations', 'prisma', 'help', 'myplan'], homeVariant: 'operational' }),
  p({ key: 'growth', audience: 'company', name: 'Growth', rank: 3, monthlyCents: 5900, annualMonthlyEquivalentCents: 4500, minPaidSeats: 5, maxSeats: null, modules: GROWTH_M, order: ['home', 'prisma', 'academy', 'evaluations', 'clockin', 'timeoff', 'screening', 'analytics', 'talent', 'people', 'skills', 'growth', 'help', 'myplan'], homeVariant: 'development' }),
  p({ key: 'complete_360', audience: 'company', name: 'Complete 360°', rank: 4, monthlyCents: 7900, annualMonthlyEquivalentCents: 5900, minPaidSeats: 5, maxSeats: null, modules: GROWTH_M, order: ['home', 'clockin', 'timeoff', 'evaluations', 'prisma', 'academy', 'screening', 'analytics', 'talent', 'people', 'skills', 'growth', 'help', 'myplan'], homeVariant: 'center360' }),
]);

export const proposedPlan = (key: string) => PROPOSED_PLANS.find(x => x.key === key) ?? null;
export const isProposedPlanKey = (k: string): k is ProposedPlanKey => PROPOSED_PLANS.some(x => x.key === k);
export const isLegacyPlanKey = (k: string): k is LegacyPlanKey => ['free', 'starter', 'pro', 'enterprise'].includes(k);

/** Interruptor de activación: sin aprobación + certificación, los planes propuestos no rigen la UI real. */
export function proposedPlansActive(env: Record<string, string | undefined>) {
  return env.GARCILOGA_360_PLANS_APPROVED === '1' && !!env.GARCILOGA_360_PLANS_APPROVAL_REF && env.GARCILOGA_360_PLANS_CERTIFIED === '1';
}

/** Rutas → módulo de distribución (presentación; nunca autorización). */
export function moduleForHref(href: string): ModuleKey | null {
  const path = href.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  if (path === '/inicio' || path === '/dashboard') return 'home';
  if (path.startsWith('/admin')) return null; // Administrar Garciloga: separado, nunca se reordena aquí.
  if (/^\/talent\/(?:finance|operaciones)(?:\/|$)/.test(path)) return null; // finanzas/operación internas.
  if (path === '/harkat' || path.startsWith('/harkat/')) return null;
  if (path === '/asistencia' || path.startsWith('/asistencia/')) return 'clockin';
  if (path === '/time-off' || path.startsWith('/time-off/')) return 'timeoff';
  if (path === '/desempeno' || path === '/one-on-one' || /^\/teams\/[^/]+\/one-on-ones/.test(path)) return 'evaluations';
  if (path === '/screening' || path.startsWith('/screening/')) return 'screening';
  if (path === '/detroid' || path.startsWith('/detroid/')) return 'prisma';
  if (path === '/talent' || path.startsWith('/talent/')) return 'talent';
  if (path === '/help' || path === '/como-funciona') return 'help';
  if (path === '/my-modules' || /^\/teams\/[^/]+\/(?:mi-plan|modules|licenses|billing|capabilities)(?:\/|$)/.test(path)) return 'myplan';
  if (path === '/ajustes' || path === '/profile' || /^\/teams\/[^/]+\/(?:settings|permissions|invite|continuity|history)(?:\/|$)/.test(path)) return 'settings';
  return null;
}
