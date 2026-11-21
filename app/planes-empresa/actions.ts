"use server";

import { headers } from "next/headers";
import { createPlanTestCheckout, planTestCheckoutEnabled } from "../../lib/commercial/plan-test-checkout-server";

const MESSAGES: Record<string, string> = {
  PLAN_FORBIDDEN: "Solo el owner o un admin de la empresa puede contratar un plan.",
  PLAN_MIN_SEATS: "Los planes de empresa requieren al menos 5 licencias.",
  LEGACY_CONTRACT_MIGRATION_REQUIRED: "Tu empresa tiene un contrato vigente: se migra con tu consentimiento para no cobrar dos veces. Contacta a Garciloga.",
  PLAN_ALREADY_ACTIVE: "Ese plan ya está activo con esas licencias.",
  PLAN_REQUEST_KEY_REUSED: "Vuelve a intentarlo.",
  PLAN_NOT_PURCHASABLE: "Ese plan no se puede contratar.",
  PLAN_INVALID_INPUT: "Revisa el plan y el número de licencias.",
  PLAN_SEAT_REDUCTION_AT_RENEWAL: "Reducir licencias se aplica en la renovación; contacta a Garciloga.",
  PLAN_SUBSCRIPTION_MISMATCH: "No pudimos verificar tu suscripción actual. Contacta a Garciloga.",
};

export async function startPlanTestCheckout(input: { organizationId: string; plan: string; seats: number; requestKey: string }):
  Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!planTestCheckoutEnabled()) return { ok: false, error: "Función no habilitada" };
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
    const r = await createPlanTestCheckout({ ...input, origin: `${proto}://${host}` });
    return { ok: true, url: r.url };
  } catch (e) {
    const code = (e as Error)?.message ?? "";
    return { ok: false, error: MESSAGES[code] ?? "No se pudo iniciar el pago de prueba." };
  }
}
