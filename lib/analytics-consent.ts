// Client-side choice for optional, anonymous public-page visit telemetry.
// The absence of a choice must always be treated as rejection.
export const ANALYTICS_CONSENT_KEY = "garciloga:optional-analytics-consent:v1";
export const ANALYTICS_CONSENT_CHANGED = "garciloga:analytics-consent-changed";
export type AnalyticsChoice = "accepted" | "rejected";

export function readAnalyticsChoice(): AnalyticsChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const choice = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return choice === "accepted" || choice === "rejected" ? choice : null;
  } catch {
    return null;
  }
}

export function optionalAnalyticsEnabled(): boolean {
  return readAnalyticsChoice() === "accepted";
}

export function writeAnalyticsChoice(choice: AnalyticsChoice): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(ANALYTICS_CONSENT_KEY, choice); }
  catch { return; /* Storage unavailable: do not dispatch optional analytics */ }
  window.dispatchEvent(new Event(ANALYTICS_CONSENT_CHANGED));
}
