export const AVAILABILITY_HOURS = [2, 4, 8] as const;

export function parseRoutingAgent(capacity: unknown, availability: unknown) {
  if (typeof capacity !== "string" || !/^(?:[1-9][0-9]?|100)$/.test(capacity) ||
      (availability !== "" && availability !== "0" && !AVAILABILITY_HOURS.some((hours) => String(hours) === availability))) {
    return null;
  }
  return { capacity: Number(capacity), hours: availability === "" ? null : Number(availability) };
}
