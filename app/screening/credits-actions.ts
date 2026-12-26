"use server";
/** Compra de créditos con Stripe Checkout (operadores con permiso de facturación o usuarios del portal de clientes). */
import { screeningEnabled, UUID_RE } from "../../lib/screening/feature";
import { screeningError } from "../../lib/screening/errors";
import { createServerSupabase } from "../../lib/supabase-server";
import { createAdminSupabase } from "../../lib/admin";
import { consumeRateLimit } from "../../lib/rate-limit";
import { creditPack, screeningCheckoutMode, stripeClient } from "../../lib/screening/credits-checkout";
import type { FormResult } from "./ui";

export async function buyCreditsAction(fd: FormData): Promise<FormResult> {
  if (!screeningEnabled()) return { ok: false, error: "Función no habilitada." };
  const mode = screeningCheckoutMode(), appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (!mode || !appUrl) return { ok: false, error: "El pago en línea no está configurado." };
  const clientId = String(fd.get("clientId") ?? ""), priceId = String(fd.get("priceId") ?? ""), from = String(fd.get("from") ?? "");
  if (!UUID_RE.test(clientId)) return { ok: false, error: "Cliente no válido." };
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Inicia sesión de nuevo." };
  if (!(await consumeRateLimit(`screening-credits-checkout:${user.id}`, 5, 600)).allowed) return { ok: false, error: "Demasiados intentos. Espera unos minutos." };
  const pack = await creditPack(priceId);
  if (!pack) return { ok: false, error: "Paquete no disponible." };

  const { data, error } = await supabase.rpc("screening_credit_order_open", {
    p_client: clientId, p_price: pack.priceId, p_credits: pack.credits, p_amount: pack.amountCents, p_currency: pack.currency, p_mode: mode,
  });
  if (error || !data) return { ok: false, error: screeningError(error) };
  const order = data as { orderId: string; sessionId: string | null; organizationId: string };
  const stripe = stripeClient(), admin = createAdminSupabase();

  // Reutiliza la sesión abierta de la misma orden para no duplicar cobros.
  if (order.sessionId) {
    const existing = await stripe.checkout.sessions.retrieve(order.sessionId).catch(() => null);
    if (existing?.status === "open" && existing.url) return { ok: true, redirect: existing.url };
    if (existing?.status === "complete") return { ok: false, error: "Este pago ya se completó; los créditos se acreditan al confirmarse." };
    await admin.rpc("screening_credit_order_session", { p_order: order.orderId, p_session: null, p_status: "expired" });
    return { ok: false, error: "La sesión de pago anterior venció. Vuelve a intentarlo." };
  }
  const back = from === "portal" ? `${appUrl}/portal-verificaciones?cliente=${clientId}` : `${appUrl}/screening/facturacion?empresa=${order.organizationId}`;
  const session = await stripe.checkout.sessions.create({
    mode: "payment", line_items: [{ price: pack.priceId, quantity: 1 }],
    client_reference_id: clientId,
    metadata: { screening_credit_order: order.orderId, organization_id: order.organizationId, client_id: clientId },
    payment_intent_data: { metadata: { screening_credit_order: order.orderId } },
    success_url: `${back}&compra=ok`, cancel_url: `${back}&compra=cancelada`,
  }, { idempotencyKey: `screening-credit-order-${order.orderId}` });
  await admin.rpc("screening_credit_order_session", { p_order: order.orderId, p_session: session.id, p_status: "pending" });
  if (!session.url) return { ok: false, error: "Stripe no devolvió la página de pago." };
  return { ok: true, message: "Abriendo Stripe…", redirect: session.url };
}
