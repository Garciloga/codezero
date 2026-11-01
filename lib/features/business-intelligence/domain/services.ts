/** F2.6 Business Services: catalog, quotes and execution state machine. Billing-ready, no charges. */
export type Service = { key: string; title: string; summary: string; baseDays: number; basePriceUsd: number; diagnostic: string[] };
export const SERVICE_CATALOG: readonly Service[] = Object.freeze([
 {key: 'support_audit', title: 'Auditoría de Customer Support', summary: 'Revisión de calidad, tiempos y procesos de soporte.', baseDays: 15, basePriceUsd: 2400, diagnostic: ['Tamaño del equipo de soporte', 'Volumen mensual de tickets', 'Herramienta de ticketing actual']},
 {key: 'operations_diagnostic', title: 'Diagnóstico de operaciones', summary: 'Mapa de operación, riesgos y prioridades.', baseDays: 10, basePriceUsd: 1800, diagnostic: ['Áreas involucradas', 'Principal problema operativo']},
 {key: 'process_optimization', title: 'Optimización de procesos', summary: 'Rediseño de procesos con indicadores antes/después.', baseDays: 20, basePriceUsd: 3200, diagnostic: ['Proceso a optimizar', 'Indicador actual disponible']},
 {key: 'onboarding_design', title: 'Diseño de onboarding', summary: 'Programa de incorporación por puesto.', baseDays: 15, basePriceUsd: 2200, diagnostic: ['Puestos a incorporar', 'Duración actual del onboarding']},
 {key: 'competency_assessment', title: 'Evaluación de competencias', summary: 'Evaluación basada en la matriz de competencias Garciloga.', baseDays: 10, basePriceUsd: 1500, diagnostic: ['Número de personas', 'Puestos evaluados']},
 {key: 'team_leader_consulting', title: 'Consultoría para Team Leaders', summary: 'Acompañamiento de liderazgo operativo.', baseDays: 30, basePriceUsd: 2800, diagnostic: ['Número de líderes', 'Retos principales']},
 {key: 'retention_diagnostic', title: 'Diagnóstico de retención', summary: 'Análisis de salud de cuentas y causas de churn.', baseDays: 12, basePriceUsd: 2000, diagnostic: ['Número de cuentas activas', 'Renovaciones próximas']},
 {key: 'kpi_setup', title: 'Configuración de indicadores empresariales', summary: 'Definición y tablero de KPIs.', baseDays: 8, basePriceUsd: 1200, diagnostic: ['Indicadores actuales', 'Fuentes de datos']},
]);
export const findService = (k: string) => SERVICE_CATALOG.find(s => s.key === k) ?? null;
export const REQUEST_STATES = ['requested','diagnosing','quoted','approved','rejected','in_progress','delivered','closed','cancelled'] as const;
export type RequestState = typeof REQUEST_STATES[number];
const T: Record<RequestState, RequestState[]> = {
 requested: ['diagnosing','cancelled'], diagnosing: ['quoted','cancelled'], quoted: ['approved','rejected','quoted'],
 approved: ['in_progress','cancelled'], rejected: ['quoted','closed'], in_progress: ['delivered'], delivered: ['closed','in_progress'],
 closed: [], cancelled: [],
};
export const canMove = (a: RequestState, b: RequestState) => T[a].includes(b);
/** Quote in integer cents. Billing provider is NEVER called: billing_status stays 'not_billed'. */
export function buildQuote(service: Service, input: {scopeMultiplier: number; discountPct: number}) {
 if (!(input.scopeMultiplier >= 0.5 && input.scopeMultiplier <= 5)) throw Error('QUOTE_SCOPE');
 if (!(input.discountPct >= 0 && input.discountPct <= 30)) throw Error('QUOTE_DISCOUNT');
 const subtotal = Math.round(service.basePriceUsd * 100 * input.scopeMultiplier);
 const discount = Math.round(subtotal * input.discountPct / 100);
 return {currency: 'USD', subtotal_cents: subtotal, discount_cents: discount, total_cents: subtotal - discount, estimated_days: Math.ceil(service.baseDays * input.scopeMultiplier), billing_status: 'not_billed' as const};
}
/** Milestone-based progress; overdue milestones flagged. */
export function projectProgress(ms: {status: string; due_on: string | null}[], today: string) {
 if (!ms.length) return {pct: 0, overdue: 0};
 return {pct: Math.round(ms.filter(m => m.status === 'done').length / ms.length * 100), overdue: ms.filter(m => m.status !== 'done' && m.due_on && m.due_on < today).length};
}
