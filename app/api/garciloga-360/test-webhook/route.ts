import Stripe from 'stripe';
import { createAdminSupabase } from '../../../../lib/admin';
import { syncGarciloga360TestEvent } from '../../../../lib/plan-360-webhook';
import { garciloga360TestCheckoutEnabled } from '../../../../lib/plan-360-checkout';

/**
 * Webhook EXCLUSIVO de Stripe Test para Garciloga 360°. Apagado salvo
 * GARCILOGA_360_TEST_CHECKOUT=1 + GARCILOGA_360_TEST_WEBHOOK=1 + secreto propio.
 * Eventos en modo real se rechazan; nunca comparte secreto con el webhook de producción.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_TEST_WEBHOOK_SECRET_GARCILOGA_360;
  if (!garciloga360TestCheckoutEnabled(process.env) || process.env.GARCILOGA_360_TEST_WEBHOOK !== '1' || !secret)
    return new Response('Not found', { status: 404 });
  const signature = request.headers.get('stripe-signature');
  if (!signature) return new Response('Missing signature', { status: 400 });
  const stripe = new Stripe(process.env.STRIPE_TEST_SECRET_KEY!);
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return new Response('Invalid signature', { status: 400 }); }
  if (event.livemode) return new Response('Live events are not accepted here', { status: 400 });
  try {
    const result = await syncGarciloga360TestEvent(stripe as never, createAdminSupabase() as never, event as never);
    return Response.json({ received: true, result });
  } catch {
    return new Response('Sync failed', { status: 500 });
  }
}
