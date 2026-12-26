import Stripe from 'stripe';
import {assertMode} from './live.ts';
import type { createAdminSupabase } from '../../admin.ts';
import { claimStripeEvent, finishStripeEvent } from '../../stripe-event-lease.ts';
import { talentPrice, reconciliationRow } from './stripe-adapter.ts';
import { stripeCatalog, ratio } from './catalog.ts';

const objectId = (v: string | { id: string } | null | undefined) => typeof v === 'string' ? v : v?.id;
const supported = new Set(['checkout.session.completed','checkout.session.async_payment_succeeded','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','charge.refunded','charge.dispute.created','radar.early_fraud_warning.created']);
export async function talentWebhook(req: Request, deps: { stripe: () => Stripe; db: () => ReturnType<typeof createAdminSupabase>; secret: () => string | undefined; livemode?:boolean }) {
  const live=deps.livemode??false;
  let stripe: Stripe, event: Stripe.Event;
  try { stripe = deps.stripe(); } catch { return new Response('Stripe TEST unavailable', { status: 503 }); }
  const secret = deps.secret();
  if (!secret) return new Response('Test signing secret unavailable', { status: 503 });
  try { event = stripe.webhooks.constructEvent(await req.text(), req.headers.get('stripe-signature') ?? '', secret); assertMode(event,live); }
  catch { return new Response('Invalid test event', { status: 400 }); }
  if (!supported.has(event.type)) return Response.json({ received: true, ignored: true });
  const db = deps.db();
  // Reuse the lease helper contract against a Talent-owned store. The repository's legacy
  // Stripe lease RPCs are not present in its migration baseline, so don't depend on them.
  const leaseDb = { rpc: (name: string, args: Record<string, unknown>) => db.rpc(name === 'stripe_claim_webhook_event' ? 'talent_finance_claim_event_v1' : 'talent_finance_finish_event_v1', args) };
  // Separate event namespace prevents collision with the existing education webhook.
  const leaseEvent = { id: `${live?'talent-live':'talent-test'}:${event.id}`, type: event.type };
  let lease: Awaited<ReturnType<typeof claimStripeEvent>>;
  try { lease = await claimStripeEvent(leaseDb, leaseEvent); } catch { return new Response('Event claim failed', { status: 503 }); }
  if (lease.state === 'processed') return Response.json({ duplicate: true });
  if (lease.state === 'busy') return new Response('Retry', { status: 503, headers: { 'Retry-After': '30' } });
  try {
    let invoiceId: string | undefined;
    const eventObject = event.data.object as { id: string };
    if (event.type.startsWith('checkout.session.')) {
      const checkout = await stripe.checkout.sessions.retrieve(eventObject.id); assertMode(checkout,live);
      const row = await db.from('talent_finance_subscriptions').select('*').eq('checkout_id', checkout.id).maybeSingle();
      if (row.error) throw Error('MAPPING_FAILED');
      if(live&&!row.data)throw Error('CHECKOUT_BIND_PENDING');
      if (row.data && checkout.payment_status === 'paid' && objectId(checkout.customer) === row.data.stripe_customer_id) {
        const id = objectId(checkout.subscription); if (!id) throw Error('SUBSCRIPTION_MISSING');
        const r = await db.from('talent_finance_subscriptions').update({ stripe_subscription_id: id }).eq('organization_id', row.data.organization_id);
        if (r.error) throw Error('SUBSCRIPTION_BIND_FAILED');
        await syncSubscription(stripe, db, id, event.created,live);
        const initialInvoice = objectId(checkout.invoice);
        if (initialInvoice) await syncInvoice(stripe, db, initialInvoice, event,live);
      }
    } else if (event.type.startsWith('customer.subscription.')) await syncSubscription(stripe, db, eventObject.id, event.created,live);
    else if (event.type.startsWith('invoice.')) invoiceId = eventObject.id;
    else {
      // Resolve charge -> PaymentIntent -> InvoicePayment -> Invoice. No authorization via metadata.
      let charge: Stripe.Charge;
      if (event.type === 'charge.refunded') charge = await stripe.charges.retrieve(event.data.object.id);
      else {
        const value = event.data.object as Stripe.Dispute | Stripe.Radar.EarlyFraudWarning;
        const id = objectId(value.charge); if (!id) throw Error('CHARGE_MISSING');
        charge = await stripe.charges.retrieve(id);
      }
      assertMode(charge,live);
      const pi = objectId(charge.payment_intent);
      if (pi) {
        const payments = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: pi }, limit: 10 });
        invoiceId = objectId(payments.data[0]?.invoice);
      }
      if (invoiceId) {
        const receipt = await db.from('talent_finance_receipts').select('*').eq('stripe_invoice_id', invoiceId).maybeSingle();
        if (receipt.error) throw Error('RECEIPT_LOOKUP_FAILED');
        if(live&&!receipt.data)throw Error('RECEIPT_MAPPING_PENDING');
        if (receipt.data) {
          const amount = charge.amount_refunded;
          if (event.type === 'charge.refunded') {
            const saved = await db.from('talent_finance_receipts').update({ refunded_cents: amount, refunded_net_cents: ratio(receipt.data.net_cents, amount, receipt.data.gross_cents) }).eq('stripe_invoice_id', invoiceId).lte('refunded_cents', amount);
            if (saved.error) throw Error('REFUND_SAVE_FAILED');
            if(live&&amount>=charge.amount){const hold=await db.from('talent_finance_subscriptions').update({risk_hold:true}).eq('organization_id',receipt.data.organization_id);if(hold.error)throw Error('RISK_HOLD_FAILED');}
          } else {
            const paused = await db.from('talent_finance_subscriptions').update({ risk_hold: true }).eq('organization_id', receipt.data.organization_id);
            if (paused.error) throw Error('RISK_HOLD_FAILED');
          }
          const log = await db.from('talent_finance_audit').insert({ organization_id: receipt.data.organization_id, project_id: receipt.data.project_id, action: event.type, request_id: event.id, ...(live?{client_id:receipt.data.client_id}:{}) });
          if (log.error) throw Error('AUDIT_FAILED');
        }
      }
    }
    if (invoiceId && event.type.startsWith('invoice.')) await syncInvoice(stripe, db, invoiceId, event,live);
    await finishStripeEvent(leaseDb, leaseEvent.id, lease.token, true);
    return Response.json({ received: true });
  } catch {
    await finishStripeEvent(leaseDb, leaseEvent.id, lease.token, false).catch(() => undefined);
    return new Response('Retry processing', { status: 503, headers: { 'Retry-After': '30' } });
  }
}
type Db = ReturnType<typeof createAdminSupabase>;
async function syncSubscription(stripe: Stripe, db: Db, id: string, created: number, live=false) {
  const sub = await stripe.subscriptions.retrieve(id); assertMode(sub,live);
  const customer = objectId(sub.customer);
  const row = await db.from('talent_finance_subscriptions').select('*').eq('stripe_customer_id', customer!).maybeSingle();
  if (row.error) throw Error('MAPPING_FAILED'); if (!row.data) return;
  if (!row.data.stripe_subscription_id) throw Error('CHECKOUT_BIND_PENDING');
  if (row.data.stripe_subscription_id !== id) return;
  const item = sub.items.data[0]; if (sub.items.data.length !== 1 || !item) throw Error('SUBSCRIPTION_ITEMS_REVIEW');
  const key = item.price.lookup_key;
  const product = stripeCatalog().find(p => p.prices.some(v => v.key === key));
  if (!product) throw Error('UNRECOGNIZED_TALENT_PRICE');
  const [, channel, plan] = product.key.split('_');
  const interval = item.price.recurring?.interval;
  if (interval !== 'month' && interval !== 'year') throw Error('INVALID_INTERVAL');
  await talentPrice(stripe, plan as 'desk' | 'growth' | 'scale', channel as 'enterprise' | 'standalone', interval as 'month' | 'year',live);
  const latest = typeof sub.latest_invoice === 'string' ? await stripe.invoices.retrieve(sub.latest_invoice) : sub.latest_invoice;
  const status = sub.status === 'active' && latest?.status !== 'paid' ? 'pending_payment' : sub.status;
  const r = await db.from('talent_finance_subscriptions').update({ status, plan, channel, interval, price_id: item.price.id, cancel_at_period_end: sub.cancel_at_period_end, current_period_end: item.current_period_end, last_event_at: created }).eq('organization_id', row.data.organization_id).lte('last_event_at', created);
  if (r.error) throw Error('SUBSCRIPTION_SYNC_FAILED');
  if(live&&latest?.id&&status==='active'){
   const activation=await db.rpc('talent_live_activate_v1',{p_org:row.data.organization_id,p_customer:customer,p_subscription:id,p_invoice:latest.id});
   if(activation.error)throw Error('TALENT_ACTIVATION_FAILED');
  }
}
async function syncInvoice(stripe: Stripe, db: Db, id: string, event: Stripe.Event, live=false) {
  const invoice = await stripe.invoices.retrieve(id); assertMode(invoice,live);
  if(live&&invoice.automatic_tax?.enabled!==true)throw Error('TALENT_AUTOMATIC_TAX_REQUIRED');
  const customer = objectId(invoice.customer);
  const mapped = await db.from('talent_finance_customers').select('organization_id').eq('stripe_customer_id', customer!).maybeSingle();
  if (mapped.error) throw Error('CUSTOMER_LOOKUP_FAILED'); if (!mapped.data) return;
  const subId = objectId(invoice.parent?.subscription_details?.subscription);
  const ownInvoice = await db.from('talent_finance_invoices').select('id').eq('organization_id', mapped.data.organization_id).eq('stripe_invoice_id', id).maybeSingle();
  if (ownInvoice.error) throw Error('INVOICE_LOOKUP_FAILED');
  if (!ownInvoice.data) {
    const ownSub = subId ? await db.from('talent_finance_subscriptions').select('stripe_subscription_id').eq('organization_id', mapped.data.organization_id).eq('stripe_subscription_id', subId).maybeSingle() : null;
    if (!ownSub?.data) {
      const pending = await db.from('talent_finance_subscriptions').select('stripe_subscription_id').eq('organization_id', mapped.data.organization_id).maybeSingle();
      if (pending.error) throw Error('SUBSCRIPTION_MAPPING_FAILED');
      if (subId && pending.data && !pending.data.stripe_subscription_id) throw Error('CHECKOUT_BIND_PENDING');
      if (invoice.metadata?.family === 'talent') throw Error('INVOICE_MAPPING_PENDING');
      return;
    }
  }
  const tax = (invoice.total_taxes ?? []).reduce((s, t) => s + t.amount, 0);
  const result = await db.rpc('talent_finance_invoice_event_v1', { p_event: event.id, p_type: event.type, p_org: mapped.data.organization_id, p_invoice: id, p_customer: customer, p_status: invoice.status, p_paid: invoice.amount_paid, p_net: invoice.total - tax, p_tax: tax, p_created: event.created, p_subscription: subId ?? null });
  if (result.error) throw Error('INVOICE_POST_FAILED');
  if (subId) await syncSubscription(stripe, db, subId, event.created,live);
  if (invoice.status === 'paid') {
    const payments = await stripe.invoicePayments.list({ invoice: id, status: 'paid', limit: 10 });
    for (const payment of payments.data) {
      const pi = objectId(payment.payment.payment_intent); if (!pi) continue;
      const balance = await reconciliationRow(stripe, pi,live); if (!balance) continue;
      const saved = await db.from('talent_finance_receipts').update({ stripe_fee_cents: balance.fee, balance_id: balance.id }).eq('stripe_invoice_id', id);
      if (saved.error) throw Error('RECONCILIATION_FAILED');
    }
  }
}
