import "server-only";
import Stripe from "stripe";

/**
 * Paquetes de créditos de Background Screening. El precio y la cantidad de créditos los define el
 * propietario en Stripe: cada Price listado en STRIPE_SCREENING_CREDIT_PRICES (separados por coma)
 * debe ser de pago único, estar activo y tener metadata.screening_credits (entero). Aquí no se fija
 * ningún precio comercial. Stripe Live solo con GARCILOGA_SCREENING_LIVE_CHECKOUT=1 y, además,
 * real_charges_enabled en la configuración de la organización (lo valida la base de datos).
 */
export type CreditPack = { priceId: string; credits: number; amountCents: number; currency: string; label: string };

export function screeningCheckoutMode(): "test" | "live" | null {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  if (key.startsWith("sk_test_")) return "test";
  if (key.startsWith("sk_live_") && process.env.GARCILOGA_SCREENING_LIVE_CHECKOUT === "1") return "live";
  return null;
}

const PRICE_RE = /^price_[A-Za-z0-9]{6,80}$/;
export function configuredPriceIds(): string[] {
  return (process.env.STRIPE_SCREENING_CREDIT_PRICES ?? "").split(",").map(x => x.trim()).filter(x => PRICE_RE.test(x)).slice(0, 12);
}

export function stripeClient() { return new Stripe(process.env.STRIPE_SECRET_KEY!); }

function toPack(p: Stripe.Price): CreditPack | null {
  const credits = Number(p.metadata?.screening_credits);
  if (!p.active || p.type !== "one_time" || !p.unit_amount || !Number.isInteger(credits) || credits < 1 || credits > 100000) return null;
  return { priceId: p.id, credits, amountCents: p.unit_amount, currency: p.currency.toUpperCase(), label: p.nickname ?? "" };
}

/** Paquetes válidos; sin modo de checkout o sin Prices configurados devuelve lista vacía. */
export async function creditPacks(): Promise<CreditPack[]> {
  const ids = configuredPriceIds();
  if (!screeningCheckoutMode() || ids.length === 0) return [];
  const stripe = stripeClient();
  const prices = await Promise.all(ids.map(id => stripe.prices.retrieve(id).catch(() => null)));
  return prices.map(p => (p ? toPack(p) : null)).filter((x): x is CreditPack => !!x).sort((a, b) => a.credits - b.credits);
}

export async function creditPack(priceId: string): Promise<CreditPack | null> {
  if (!configuredPriceIds().includes(priceId)) return null;
  const p = await stripeClient().prices.retrieve(priceId).catch(() => null);
  return p ? toPack(p) : null;
}
