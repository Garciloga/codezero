/**
 * Informational UTC schedule projection for Nara's weekly editorial planner.
 * This is NOT a scheduler, a Vercel registration check or an execution receipt.
 */
export const NARA_EDITORIAL_CRON_UTC="15 13 * * 1" as const;
const weekMs=7*24*60*60*1000;

/** The first Monday 13:15 UTC strictly after the supplied instant. */
export function nextNaraEditorialCronUtc(observedAt:string):string{
  const at=Date.parse(observedAt);
  if(!Number.isFinite(at))throw Error("NARA_CRON_INVALID_REFERENCE_TIME");
  const observed=new Date(at);
  const daysUntilMonday=(8-observed.getUTCDay())%7;
  const candidate=Date.UTC(
    observed.getUTCFullYear(),observed.getUTCMonth(),
    observed.getUTCDate()+daysUntilMonday,13,15,0,0
  );
  const next=candidate<=at?candidate+weekMs:candidate;
  return new Date(next).toISOString();
}
