/** Typed adapter for future Business Operations (Frente 1) data. Front 2 never imports Front 1 code:
 * the integration registers a provider later. Until then the null provider reports 'unavailable'
 * and every module keeps working with its own records or validated imports. */
import {parseEvent, type BusinessEvent} from '../domain/contract.ts';
export type OperationalMetric = { metric: string; value: number; period_start: string; processKey: string };
export interface OperationsDataProvider {
 readonly status: 'connected' | 'unavailable';
 listMetrics(organizationId: string, processKey: string, sinceIso: string): Promise<OperationalMetric[]>;
}
export const unavailableOperationsProvider: OperationsDataProvider = Object.freeze({
 status: 'unavailable' as const, async listMetrics() { return []; },
});
let provider: OperationsDataProvider = unavailableOperationsProvider;
/** Integration hook — to be called only by a reviewed integration PR. */
export function registerOperationsProvider(p: OperationsDataProvider) { provider = p; }
export const operationsProvider = () => provider;
/** Maps Front 1 events to Front 2 inputs. Accepts but does not require them; nothing subscribes yet. */
export function mapForeignEvent(raw: unknown): {kind: 'process_metric'; organizationId: string; metric: string; value: number; period_start: string} | null {
 const e: BusinessEvent | null = parseEvent(raw);
 if (!e) return null;
 if (e.eventType === 'operations.task.completed' || e.eventType === 'handoff.completed') {
  const minutes = Number((e.payload as Record<string, unknown>).cycleMinutes);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return {kind: 'process_metric', organizationId: e.organizationId, metric: e.eventType === 'handoff.completed' ? 'handoff_cycle_minutes' : 'task_cycle_minutes', value: minutes, period_start: e.occurredAt.slice(0, 10)};
 }
 return null;
}
