/**
 * Advanced Service 360° indicators computed only from records supplied by the
 * caller (already scoped to one organization by RLS). Each indicator returns
 * `null` with its sample size when the evidence is insufficient, so the UI can
 * render a "sin datos" state instead of a fabricated value.
 */
export type MetricTicket = {
  id: string; channel: string; agentId: string | null; createdAt: string; resolvedAt: string | null;
  reopenedCount: number; agentReplies: number; qualityScore?: number | null;
};
export type MetricCall = { direction: "inbound" | "outbound"; outcome: string; queuedSeconds: number | null };
export type Indicator = { value: number | null; sample: number };

const MIN_SAMPLE = 5;
const ratio = (hits: number, sample: number, min = MIN_SAMPLE): Indicator =>
  ({ value: sample >= min ? Math.round((hits / sample) * 1000) / 10 : null, sample });

export function volumeByChannel(tickets: MetricTicket[]) {
  const counts = new Map<string, number>();
  for (const ticket of tickets) counts.set(ticket.channel, (counts.get(ticket.channel) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([channel, count]) => ({ channel, count }));
}

/** First-contact resolution: resolved, never reopened, with at most one agent reply. */
export function firstContactResolution(tickets: MetricTicket[]): Indicator {
  const resolved = tickets.filter((ticket) => ticket.resolvedAt);
  return ratio(resolved.filter((ticket) => ticket.reopenedCount === 0 && ticket.agentReplies <= 1).length, resolved.length);
}

export function reopenRate(tickets: MetricTicket[]): Indicator {
  const resolved = tickets.filter((ticket) => ticket.resolvedAt);
  return ratio(resolved.filter((ticket) => ticket.reopenedCount > 0).length, resolved.length);
}

/** Abandonment: inbound calls that ended while waiting in queue. */
export function callAbandonment(calls: MetricCall[]): Indicator {
  const inbound = calls.filter((call) => call.direction === "inbound");
  return ratio(inbound.filter((call) => call.outcome === "abandoned" || (call.outcome === "no-answer" && call.queuedSeconds !== null)).length, inbound.length);
}

export function agentProductivity(tickets: MetricTicket[]) {
  const byAgent = new Map<string, { resolved: number; quality: number[] }>();
  for (const ticket of tickets) {
    if (!ticket.agentId || !ticket.resolvedAt) continue;
    const entry = byAgent.get(ticket.agentId) ?? { resolved: 0, quality: [] };
    entry.resolved += 1;
    if (typeof ticket.qualityScore === "number") entry.quality.push(ticket.qualityScore);
    byAgent.set(ticket.agentId, entry);
  }
  return [...byAgent].map(([agentId, { resolved, quality }]) => ({
    agentId, resolved,
    quality: { value: quality.length >= 3 ? Math.round((quality.reduce((a, b) => a + b, 0) / quality.length) * 10) / 10 : null, sample: quality.length },
  })).sort((a, b) => b.resolved - a.resolved);
}

/** Occupancy: open assigned tickets over configured capacity across available agents. */
export function occupancy(agents: { openTickets: number; capacity: number; available: boolean }[]): Indicator {
  const active = agents.filter((agent) => agent.available && agent.capacity > 0);
  const capacity = active.reduce((sum, agent) => sum + agent.capacity, 0);
  const load = active.reduce((sum, agent) => sum + agent.openTickets, 0);
  return { value: capacity ? Math.round((load / capacity) * 1000) / 10 : null, sample: active.length };
}

/** Cost per resolved ticket from recorded provider costs + optional labor cost; null without both inputs. */
export function costPerTicket(input: { providerCostCents: number | null; laborCostCents: number | null; resolvedTickets: number }): Indicator {
  if (input.providerCostCents === null || input.resolvedTickets < MIN_SAMPLE) return { value: null, sample: input.resolvedTickets };
  return { value: Math.round((input.providerCostCents + (input.laborCostCents ?? 0)) / input.resolvedTickets) / 100, sample: input.resolvedTickets };
}

/** 7×24 heat map of ticket creation in a time zone. */
export function creationHeatmap(tickets: MetricTicket[], timeZone = "UTC") {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const format = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", hourCycle: "h23" });
  for (const ticket of tickets) {
    const parts = Object.fromEntries(format.formatToParts(new Date(ticket.createdAt)).map((part) => [part.type, part.value]));
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    if (day >= 0) grid[day][Number(parts.hour)] += 1;
  }
  return { grid, sample: tickets.length, max: Math.max(0, ...grid.flat()) };
}

/** Period-over-period change in percentage points or percent; null when either side lacks data. */
export function trend(current: Indicator, previous: Indicator) {
  return current.value === null || previous.value === null ? null : Math.round((current.value - previous.value) * 10) / 10;
}
