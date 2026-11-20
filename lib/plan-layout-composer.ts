/**
 * Compositor único de distribución por contexto de contratación.
 *
 * Entrada: destinos YA autorizados por el servidor (navigationForWorkspace + loaders)
 * y un contexto de plan VERIFICADO en servidor. Salida: sidebar, navegación móvil,
 * widgets de Inicio, accesos rápidos, búsqueda, breadcrumbs, «Mi plan y mis módulos»,
 * secciones de configuración y ofertas de ampliación.
 *
 * Invariantes (probadas en tests/plan-layout-composer.test.mjs):
 * - Nunca añade un destino que no venga en la entrada: solo filtra y ordena.
 * - Contrato no verificable ⇒ estado `unverified` (no Free) con superficie mínima segura.
 * - Sesión sin resolver ⇒ estado `loading` sin secciones restringidas.
 * - Planes vigentes (legacy) conservan todos sus destinos; solo cambia el orden.
 * - Administrar Garciloga, Harkat y Finanzas internas quedan fuera del menú operativo.
 */
import { suiteForHref, type SuiteNavGroup } from './suite-navigation.ts';
import {
  PROPOSED_PLANS, isLegacyPlanKey, isProposedPlanKey, moduleForHref, proposedPlan,
  type LegacyPlanKey, type ModuleKey, type PlanKey, type ProposedPlan,
} from './plan-layout-catalog.ts';
import { layoutLabel, type LayoutLocale } from './plan-layout-i18n.ts';

export type LayoutRole = 'owner' | 'admin' | 'manager' | 'employee' | 'guest';
export type ContractVerification = 'loading' | 'verified' | 'unverified' | 'expired';
export type LayoutContext = {
  session: 'loading' | 'resolved';
  organizationId: string | null;
  plan: PlanKey | null;
  contract: ContractVerification;
  role: LayoutRole;
  /** Entitlements verificados en servidor (organization_module_entitlements). */
  entitlements: readonly string[];
  seats: { purchased: number; assigned: number; userHasSeat: boolean };
  /** Flags de servidor por funcionalidad (p. ej. CODEZERO_TIME_TRACKING). Falso/ausente = oculto. */
  flags: Readonly<Partial<Record<ModuleKey, boolean>>>;
  locale: LayoutLocale;
  theme: 'light' | 'dark' | 'system';
  /** Activación explícita de planes propuestos (proposedPlansActive). Por defecto, false. */
  proposedPlansActive: boolean;
};
export type LayoutItem = { label: string; href: string; icon: string; module: ModuleKey | 'other' };
export type LayoutSection = { module: ModuleKey | 'other'; title: string; items: LayoutItem[] };
export type ModuleStatus = 'included_active' | 'included_disabled' | 'not_contracted' | 'requires_seat' | 'requires_role' | 'not_available_yet';
export type Layout = {
  state: 'loading' | 'ready' | 'unverified' | 'expired';
  catalogVersion: string; plan: PlanKey | null; homeVariant: ProposedPlan['homeVariant'] | 'legacy' | 'safe';
  sidebar: LayoutSection[]; mobileTabs: LayoutItem[]; quickActions: LayoutItem[];
  dashboardWidgets: ModuleKey[]; search: LayoutItem[]; settingsSections: string[];
  myPlan: { module: ModuleKey; status: ModuleStatus }[];
  upgrades: { plan: string; name: string; adds: ModuleKey[] }[];
  /** Ciclos 360° de grupo: requieren ≥12 evaluados con seat (propuesta 2026-11-19, sección D). null = no aplica. */
  review360: { eligible: boolean; licensedSeats: number; minimum: number; missing: number } | null;
  theme: LayoutContext['theme']; locale: LayoutLocale; notice: string | null;
};

/** Mínimo global de evaluados con seat para ejecutar un ciclo 360° (nunca evaluaciones individuales). */
export const REVIEW_360_MIN = 12;
const ADMIN_ROLES = new Set<LayoutRole>(['owner', 'admin']);
const SUITE_TO_MODULE: Record<string, ModuleKey | null> = {
  home: 'home', academy: 'academy', prisma: 'prisma', skills: 'skills', growth: 'growth', people: 'people',
  workforce: 'clockin', intelligence: 'analytics', talent: 'talent', account: 'settings', operator: null, other: null,
};
const ICON: Record<ModuleKey | 'other', string> = {
  home: 'home', people: 'team', clockin: 'clock', timeoff: 'approval', evaluations: 'competency', prisma: 'prisma',
  academy: 'academy', growth: 'route', skills: 'competency', screening: 'shield', analytics: 'analytics',
  talent: 'person', help: 'compass', myplan: 'settings', settings: 'settings', other: 'compass',
};
/** Módulos sin pantallas publicadas hoy: nunca se muestran como disponibles. */
const NOT_SHIPPED = new Set<ModuleKey>(['screening']);
/** Screening se libera solo con su flag de servidor (GARCILOGA_SCREENING_BACKGROUND); sin él, nunca aparece. */
const notShipped = (m: ModuleKey, ctx: LayoutContext) => NOT_SHIPPED.has(m) && !(m === 'screening' && ctx.flags.screening === true);
/** Rutas de configuración que solo propietario/administrador ven aun si el servidor las enviara. */
// mi-plan es visible para todo miembro: owner/admin ven la matriz; colaboradores, una vista de solo lectura.
const ADMIN_ONLY = /^\/teams\/[^/]+\/(?:permissions|invite|billing|licenses|modules|capabilities|continuity|settings)(?:\/|$)|[?&]empresa|#asistencia/;
/** Rol mínimo por módulo (defensa en profundidad de presentación). */
const MIN_ROLE: Partial<Record<ModuleKey, readonly LayoutRole[]>> = {
  analytics: ['owner', 'admin', 'manager'],
  screening: ['owner', 'admin'],
  talent: ['owner', 'admin', 'manager'],
};
const GUEST_MODULES = new Set<ModuleKey>(['home', 'help']);
const LEGACY_ORDER: ModuleKey[] = ['home', 'people', 'clockin', 'timeoff', 'evaluations', 'academy', 'prisma', 'skills', 'growth', 'analytics', 'talent', 'screening', 'help', 'myplan', 'settings'];
const ALL_MODULES = LEGACY_ORDER;

export function classifyHref(href: string): ModuleKey | 'other' | null {
  const direct = moduleForHref(href);
  if (direct) return direct;
  const path = href.split(/[?#]/)[0];
  if (path.startsWith('/admin') || path.startsWith('/harkat') || /^\/talent\/(?:finance|operaciones)/.test(path)) return null;
  const suite = suiteForHref(href);
  if (suite === 'operator') return null;
  return SUITE_TO_MODULE[suite] ?? 'other';
}

function roleAllows(m: ModuleKey, role: LayoutRole) {
  if (role === 'guest') return GUEST_MODULES.has(m);
  const req = MIN_ROLE[m];
  return !req || req.includes(role);
}

function planModules(plan: PlanKey | null, ctx: LayoutContext): { modules: Set<ModuleKey> | 'all'; order: ModuleKey[]; spec: ProposedPlan | null } {
  if (plan && isProposedPlanKey(plan) && ctx.proposedPlansActive) {
    const spec = proposedPlan(plan)!;
    return { modules: new Set(spec.modules), order: [...spec.order, ...ALL_MODULES.filter(m => !spec.order.includes(m))], spec };
  }
  // Contrato vigente o plan propuesto no activado: conservar derechos existentes, no filtrar.
  return { modules: 'all', order: LEGACY_ORDER, spec: null };
}

const empty = (ctx: LayoutContext, state: Layout['state'], notice: string | null): Layout => ({
  state, catalogVersion: 'garciloga-360-proposal-2026-11-19', plan: null, homeVariant: 'safe', sidebar: [], mobileTabs: [], quickActions: [],
  dashboardWidgets: [], search: [], settingsSections: [], myPlan: [], upgrades: [], review360: null, theme: ctx.theme, locale: ctx.locale, notice,
});

export function composeLayout(authorized: readonly SuiteNavGroup[], ctx: LayoutContext): Layout {
  if (ctx.session === 'loading' || ctx.contract === 'loading') return empty(ctx, 'loading', null);

  const safe = ctx.organizationId !== null && (ctx.contract === 'unverified' || ctx.contract === 'expired');
  const { modules, order, spec } = safe ? { modules: new Set<ModuleKey>(['home', 'help', 'myplan']), order: LEGACY_ORDER, spec: null } : planModules(ctx.plan, ctx);
  const isAdmin = ADMIN_ROLES.has(ctx.role);
  const seatOk = ctx.organizationId === null || isAdmin || ctx.seats.userHasSeat;

  const buckets = new Map<ModuleKey | 'other', LayoutItem[]>();
  const seen = new Set<string>();
  for (const g of authorized) for (const raw of g.items) {
    const [label, href, icon] = raw;
    if (!href || seen.has(href)) continue;
    const m = classifyHref(href);
    if (m === null) continue;
    if (m !== 'other') {
      if (modules !== 'all' && !modules.has(m)) continue;
      if (!roleAllows(m, ctx.role)) continue;
      if (notShipped(m, ctx)) continue;
      if (ctx.flags[m] === false) continue;
      if (!seatOk && !['home', 'help', 'myplan', 'settings'].includes(m)) continue;
    } else if (ctx.role === 'guest' || safe) continue;
    if (!isAdmin && ADMIN_ONLY.test(href)) continue;
    seen.add(href);
    const list = buckets.get(m) ?? [];
    list.push({ label, href, icon: icon ?? ICON[m], module: m });
    buckets.set(m, list);
  }

  const sidebar: LayoutSection[] = [...order, 'other' as const]
    .filter(m => buckets.get(m)?.length)
    .map(m => ({ module: m, title: layoutLabel(ctx.locale, m), items: buckets.get(m)! }));
  const operational = sidebar.filter(s => s.module !== 'settings' && s.module !== 'other');
  const firstOf = (s: LayoutSection) => s.items[0];

  const myPlan = ALL_MODULES.filter(m => m !== 'settings').map(m => ({ module: m, status: moduleStatus(m, modules, ctx, seatOk) }));
  const upgrades = !spec || !isAdmin ? [] : PROPOSED_PLANS
    .filter(p => p.audience === spec.audience && p.rank > spec.rank)
    .map(p => ({ plan: p.key, name: p.name, adds: p.modules.filter(m => !spec.modules.includes(m) && !notShipped(m, ctx)) }))
    .filter(u => u.adds.length > 0);

  return {
    state: safe ? (ctx.contract as 'unverified' | 'expired') : 'ready',
    catalogVersion: 'garciloga-360-proposal-2026-11-19',
    plan: safe ? null : ctx.plan,
    homeVariant: safe ? 'safe' : spec?.homeVariant ?? 'legacy',
    sidebar,
    mobileTabs: operational.slice(0, 4).map(firstOf),
    quickActions: operational.filter(s => s.module !== 'home').slice(0, 6).map(firstOf),
    dashboardWidgets: operational.map(s => s.module as ModuleKey).filter(m => m !== 'help' && m !== 'myplan'),
    search: sidebar.flatMap(s => s.items),
    settingsSections: isAdmin && !safe ? ['organization', 'roles_permissions', 'seats', 'billing', 'modules', 'appearance', 'language'] : ['profile', 'appearance', 'language'],
    myPlan, upgrades, theme: ctx.theme, locale: ctx.locale,
    review360: safe || !spec || !['growth', 'complete_360'].includes(spec.key) || !isAdmin ? null
      : { eligible: ctx.seats.assigned >= REVIEW_360_MIN, licensedSeats: ctx.seats.assigned, minimum: REVIEW_360_MIN, missing: Math.max(0, REVIEW_360_MIN - ctx.seats.assigned) },
    notice: safe ? layoutLabel(ctx.locale, ctx.contract === 'expired' ? 'notice_expired' : 'notice_unverified') : null,
  };
}

function moduleStatus(m: ModuleKey, modules: Set<ModuleKey> | 'all', ctx: LayoutContext, seatOk: boolean): ModuleStatus {
  if (notShipped(m, ctx)) return 'not_available_yet';
  if (modules !== 'all' && !modules.has(m)) return 'not_contracted';
  if (!roleAllows(m, ctx.role)) return 'requires_role';
  if (!seatOk && !['home', 'help', 'myplan'].includes(m)) return 'requires_seat';
  if (ctx.flags[m] === false) return 'included_disabled';
  return 'included_active';
}

/** Breadcrumbs a partir del layout compuesto (sin rutas no autorizadas). */
export function breadcrumbsFor(layout: Layout, href: string): { label: string; href?: string }[] {
  for (const s of layout.sidebar) {
    const it = s.items.find(i => i.href === href);
    if (it) return [{ label: s.title, href: s.items[0].href }, { label: it.label }];
  }
  return [];
}

/** Clave de recálculo: cualquier cambio de organización, plan, seats, rol o entitlements invalida el layout. */
export function layoutCacheKey(ctx: LayoutContext) {
  return JSON.stringify([ctx.organizationId, ctx.plan, ctx.contract, ctx.role, [...ctx.entitlements].sort(), ctx.seats, ctx.flags, ctx.locale, ctx.proposedPlansActive]);
}
export type { LegacyPlanKey };
export { isLegacyPlanKey };

/** Adaptador al formato del shell actual (SuiteNavGroup). Solo destinos ya presentes en la entrada. */
export function toSuiteGroups(layout: Layout): SuiteNavGroup[] {
  return layout.sidebar.map(s => ({ title: s.title.toLocaleUpperCase(layout.locale), items: s.items.map(i => [i.label, i.href, i.icon]) }));
}

/** Rol de organización (organization_members.role) → rol de distribución. Desconocido ⇒ empleado. */
export function layoutRoleFor(orgRole: string | null | undefined, hasOrganization: boolean): LayoutRole {
  if (!hasOrganization) return 'employee';
  if (orgRole === 'owner' || orgRole === 'admin') return orgRole;
  if (orgRole === 'manager' || orgRole === 'supervisor') return 'manager';
  if (orgRole === 'guest') return 'guest';
  return 'employee';
}

/** Ordena/filtra accesos rápidos de Inicio con las mismas reglas del menú. Nunca añade enlaces. */
export function orderHomeLinks<T extends { href: string; label: string }>(links: readonly T[], ctx: LayoutContext): T[] {
  const layout = composeLayout([{ title: '', items: links.map(l => [l.label, l.href, '']) }], ctx);
  // En 'unverified'/'expired' el layout ya quedó reducido a la superficie mínima segura.
  const byHref = new Map(links.map(l => [l.href, l]));
  return layout.search.map(i => byHref.get(i.href)!).filter(Boolean);
}
