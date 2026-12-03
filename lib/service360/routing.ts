export const AVAILABILITY_HOURS = [2, 4, 8] as const;

export function parseRoutingAgent(capacity: unknown, availability: unknown) {
  if (typeof capacity !== "string" || !/^(?:[1-9][0-9]?|100)$/.test(capacity) ||
      (availability !== "" && availability !== "0" && !AVAILABILITY_HOURS.some((hours) => String(hours) === availability))) {
    return null;
  }
  return { capacity: Number(capacity), hours: availability === "" ? null : Number(availability) };
}

export function parseSkillCodes(input: unknown) {
  if (typeof input !== "string" || input.length > 500) return null;
  const codes = input.trim() ? input.toLowerCase().split(",").map((code) => code.trim()) : [];
  if (codes.length > 12 || codes.some((code) => !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(code))) return null;
  return [...new Set(codes)];
}

export function summarizeRoutingCapacity(
  agents: readonly { maxActive: number | null; availableUntil: string | null; active: number; available?: boolean }[],
  now: number,
) {
  let availableAgents = 0;
  let freeSlots = 0;
  for (const agent of agents) {
    const available = agent.available ?? Boolean(agent.availableUntil && Date.parse(agent.availableUntil) > now);
    if (agent.maxActive === null || !available) continue;
    availableAgents++;
    freeSlots += Math.max(0, agent.maxActive - agent.active);
  }
  return { availableAgents, freeSlots };
}
export const AVAILABILITY_SOURCES = ["manual", "shift", "attendance", "presence"] as const;
