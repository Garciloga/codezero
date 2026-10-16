import { CRM_STAGES } from "./domain.ts";

/**
 * Illustrative stage weighting, NOT an approved sales forecast or promise.
 * Retain exact integer cents, never mix currencies or sum USD with MXN.
 */
export const CRM_STAGE_WEIGHTS = {
  qualification: 10,
  discovery: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
} as const satisfies Record<(typeof CRM_STAGES)[number],number>;

export type CrmForecastEntry = {
  stage: string;
  currency: string;
  amount_cents: string | number;
  opportunity_count: string | number;
};

export type CrmCurrencyForecast = {
  currency: "MXN" | "USD";
  openCents: string;
  weightedOpenCents: string;
  wonCents: string;
  lostCents: string;
  openCount: number;
  wonCount: number;
  lostCount: number;
};

function amount(value: string | number): bigint {
  // Numeric values beyond MAX_SAFE_INTEGER may already be rounded by JSON.
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw Error("CRM_FORECAST_AMOUNT_UNSAFE");
  }
  if (!/^(0|[1-9]\d*)$/.test(String(value))) throw Error("CRM_FORECAST_AMOUNT_INVALID");
  return BigInt(value);
}
function count(value: string | number): number {
  if (!/^(0|[1-9]\d*)$/.test(String(value))) throw Error("CRM_FORECAST_COUNT_INVALID");
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw Error("CRM_FORECAST_COUNT_UNSAFE");
  return n;
}
function safeCountAdd(left: number, right: number): number {
  const total=left+right;
  if (!Number.isSafeInteger(total)) throw Error("CRM_FORECAST_COUNT_OVERFLOW");
  return total;
}

export function crmForecast(entries: readonly CrmForecastEntry[]): CrmCurrencyForecast[] {
  const groups = new Map<"MXN" | "USD",{
    openCents:bigint; weightedOpenCents:bigint; wonCents:bigint; lostCents:bigint;
    openCount:number; wonCount:number; lostCount:number
  }>();
  for (const row of entries) {
    if (row.currency !== "MXN" && row.currency !== "USD") throw Error("CRM_FORECAST_CURRENCY_INVALID");
    if (!Object.prototype.hasOwnProperty.call(CRM_STAGE_WEIGHTS,row.stage)) throw Error("CRM_FORECAST_STAGE_INVALID");
    const value = amount(row.amount_cents);
    const qty = count(row.opportunity_count);
    const state = groups.get(row.currency) ?? {
      openCents:0n,weightedOpenCents:0n,wonCents:0n,lostCents:0n,
      openCount:0,wonCount:0,lostCount:0
    };
    if (row.stage === "won") {
      state.wonCents += value; state.wonCount = safeCountAdd(state.wonCount,qty);
    } else if (row.stage === "lost") {
      state.lostCents += value; state.lostCount = safeCountAdd(state.lostCount,qty);
    } else {
      state.openCents += value;
      state.openCount = safeCountAdd(state.openCount,qty);
      const pct = BigInt(CRM_STAGE_WEIGHTS[row.stage as keyof typeof CRM_STAGE_WEIGHTS]);
      state.weightedOpenCents += (value * pct + 50n) / 100n;
    }
    groups.set(row.currency,state);
  }
  return Array.from(groups,([currency,g])=>({
    currency,openCents:String(g.openCents),weightedOpenCents:String(g.weightedOpenCents),
    wonCents:String(g.wonCents),lostCents:String(g.lostCents),
    openCount:g.openCount,wonCount:g.wonCount,lostCount:g.lostCount
  })).sort((a,b)=>a.currency.localeCompare(b.currency));
}

export function crmFormatCents(value: string, currency: "MXN" | "USD"): string {
  const cents = amount(value);
  const pesos = cents/100n;
  const fraction = String(cents % 100n).padStart(2,"0");
  return currency+" "+new Intl.NumberFormat("es-MX",{maximumFractionDigits:0}).format(pesos)+"."+fraction;
}
