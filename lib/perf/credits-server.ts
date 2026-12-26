import "server-only";
import { REVIEW_360_CYCLE_PACKAGES } from "../commercial-360-cycle-proposal.mjs";

/**
 * Paquetes grupales 360°. El catálogo (capacidad) es el aprobado en lib/commercial-360-cycle-proposal.mjs;
 * el precio cobrado es SIEMPRE el del Price de Stripe configurado por la empresa (nunca se calcula aquí).
 * Sin Price configurado el paquete no se ofrece.
 * Stripe Live solo con GARCILOGA_PERF360_LIVE_CHECKOUT=1 (autorización expresa del owner).
 */
export type PackageKey = "team" | "business" | "corporate" | "enterprise";
const ENV: Record<PackageKey, string> = {
  team: "STRIPE_PRICE_PERF360_TEAM", business: "STRIPE_PRICE_PERF360_BUSINESS",
  corporate: "STRIPE_PRICE_PERF360_CORPORATE", enterprise: "STRIPE_PRICE_PERF360_ENTERPRISE",
};

export function perf360Packages() {
  return REVIEW_360_CYCLE_PACKAGES.map(p => ({
    key: p.key as PackageKey, name: p.name, capacity: p.capacity,
    priceId: process.env[ENV[p.key as PackageKey]] || null,
  }));
}

export function perf360CheckoutMode(): "test" | "live" | null {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  if (key.startsWith("sk_test_")) return "test";
  if (key.startsWith("sk_live_") && process.env.GARCILOGA_PERF360_LIVE_CHECKOUT === "1") return "live";
  return null;
}

export const PERF360_CREDIT_VALID_MONTHS = 12;
