/**
 * Weak, observable hint for Vercel Cron requests.
 *
 * Both headers can be forged. This hint MUST NEVER be used to authorize
 * requests, record SQL scheduler provenance or transfer publisher ownership.
 * Bearer CRON_SECRET remains the only HTTP authentication on this route.
 * Real Vercel scheduling requires independent runtime-log corroboration.
 */
export const NARA_WEEKLY_CRON_EXPRESSION="15 13 * * 1" as const;
export type NaraCronOriginHint="vercel_cron_headers_present"|"manual_or_unknown";

export function classifyNaraCronOrigin(
  headers:Pick<Headers,"get">
):NaraCronOriginHint{
  const agent=(headers.get("user-agent")||"").trim().toLowerCase();
  const schedule=(headers.get("x-vercel-cron-schedule")||"").trim();
  return agent==="vercel-cron/1.0"&&
    schedule===NARA_WEEKLY_CRON_EXPRESSION
    ?"vercel_cron_headers_present":"manual_or_unknown";
}
