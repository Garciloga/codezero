/**
 * Billing interval for the individual Starter and Pro plans.
 *
 * Monthly is the only interval sold today. Annual stays dormant until the two
 * annual Stripe price IDs exist in the environment: without them nothing is
 * offered, shown or accepted. Monthly quotas do not depend on the interval.
 */
export const BILLING_INTERVALS = ["month", "year"] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];
export const BILLING_CURRENCIES = ["mxn", "usd"] as const;
export type BillingCurrency = (typeof BILLING_CURRENCIES)[number];
export type PaidPlan = "starter" | "pro";
type Env = Record<string, string | undefined>;

const PRICE_VARIABLES: Record<PaidPlan, Record<BillingInterval, string>> = {
  starter: { month: "STRIPE_STARTER_PRICE_ID", year: "STRIPE_STARTER_ANNUAL_PRICE_ID" },
  pro: { month: "STRIPE_PRO_PRICE_ID", year: "STRIPE_PRO_ANNUAL_PRICE_ID" },
};

const USD_PRICE_VARIABLES: Record<PaidPlan, Record<BillingInterval, string>> = {
  starter: { month: "STRIPE_STARTER_USD_PRICE_ID", year: "STRIPE_STARTER_USD_ANNUAL_PRICE_ID" },
  pro: { month: "STRIPE_PRO_USD_PRICE_ID", year: "STRIPE_PRO_USD_ANNUAL_PRICE_ID" },
};
const USD_CENTS_VARIABLES: Record<PaidPlan, Record<BillingInterval, string>> = {
  starter: { month: "STRIPE_STARTER_USD_CENTS", year: "STRIPE_STARTER_USD_ANNUAL_CENTS" },
  pro: { month: "STRIPE_PRO_USD_CENTS", year: "STRIPE_PRO_USD_ANNUAL_CENTS" },
};

/** Checkout currency defaults to MXN for existing clients. No implicit FX conversion. */
export function parseBillingCurrency(value: unknown): BillingCurrency | null {
  if (value === undefined || value === null || value === "") return "mxn";
  return typeof value === "string" && (BILLING_CURRENCIES as readonly string[]).includes(value) ? value as BillingCurrency : null;
}

/** USD is fully disabled until a reviewed price ID and approved exact amount exist. */
export function usdPriceOffer(plan: PaidPlan, interval: BillingInterval, env: Env): {priceId: string; amountCents: number} | null {
  if (env.GARCILOGA_STRIPE_USD_ENABLED !== "1") return null;
  const priceId = env[USD_PRICE_VARIABLES[plan][interval]]?.trim() ?? "";
  const centsString = env[USD_CENTS_VARIABLES[plan][interval]]?.trim() ?? "";
  if (!/^price_[A-Za-z0-9_]+$/.test(priceId) || !/^[1-9][0-9]{0,7}$/.test(centsString)) return null;
  const amountCents = Number(centsString);
  if (!Number.isSafeInteger(amountCents) || amountCents < 50) return null;
  return {priceId, amountCents};
}

/** Absent means monthly, so existing links and clients keep working. */
export function parseBillingInterval(value: unknown): BillingInterval | null {
  if (value === undefined || value === null || value === "") return "month";
  return typeof value === "string" && (BILLING_INTERVALS as readonly string[]).includes(value) ? (value as BillingInterval) : null;
}

export function basePriceId(plan: PaidPlan, interval: BillingInterval, env: Env, currency: BillingCurrency = "mxn"): string | null {
  if (currency === "usd") return usdPriceOffer(plan, interval, env)?.priceId ?? null;
  return env[PRICE_VARIABLES[plan][interval]]?.trim() || null;
}

/** Annual is offered only when both paid plans have an annual price, never one alone. */
export function annualBillingConfigured(env: Env): boolean {
  return Boolean(basePriceId("starter", "year", env) && basePriceId("pro", "year", env));
}

/** Price ID → plan for webhooks. Unset variables are skipped instead of sharing an empty key. */
export function basePriceToPlan(env: Env): Record<string, "starter" | "pro" | "enterprise"> {
  const map: Record<string, "starter" | "pro" | "enterprise"> = {};
  const add = (id: string | null | undefined, plan: "starter" | "pro" | "enterprise") => { if (id?.trim()) map[id.trim()] = plan; };
  for (const plan of ["starter", "pro"] as const) for (const interval of BILLING_INTERVALS) for (const currency of BILLING_CURRENCIES) add(basePriceId(plan, interval, env, currency), plan);
  add(env.STRIPE_ENTERPRISE_PRICE_ID, "enterprise");
  return map;
}
