// Factory injection permits local tests without instantiating a live Stripe client.
// Never falls back to STRIPE_SECRET_KEY. Not wired to any public route.
export function createTestAdapter(env, StripeClient) {
  const key=env.STRIPE_TEST_SECRET_KEY, secret=env.STRIPE_TEST_WEBHOOK_SECRET;
  if (!/^(rk|sk)_test_[A-Za-z0-9]+$/.test(key ?? '') || !/^whsec_[A-Za-z0-9]+$/.test(secret ?? '')) throw Error('TEST_CONFIG_REQUIRED');
  const stripe=new StripeClient(key);
  const testObject = object => {
    if (!object || object.livemode !== false) throw Error('LIVE_OR_UNKNOWN_MODE_BLOCKED');
    return object;
  };
  return {
    verify(rawBody, signature) {
      const event=testObject(stripe.webhooks.constructEvent(rawBody,signature,secret));
      testObject(event.data?.object);
      if (!/^evt_[A-Za-z0-9]+$/.test(event.id)) throw Error('INVALID_EVENT');
      return event;
    },
    // Retrieve canonical state for every retry/out-of-order event; don't project event snapshots.
    async invoice(id) {
      if (!/^in_[A-Za-z0-9]+$/.test(id)) throw Error('INVALID_INVOICE');
      return testObject(await stripe.invoices.retrieve(id));
    }
  };
}
