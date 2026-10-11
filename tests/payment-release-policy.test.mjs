import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canGrantCheckoutEntitlement } from "../lib/payment-release-policy.ts";
import { validSeatQuantity, validSeatPrice } from "../lib/seat-policy.ts";

// Pure checks: all data below is synthetic and no Stripe keys or network calls
// are used. These do not replace Stripe Test end-to-end verification.
test("paid Checkout can grant access only for eligible signed event types", () => {
  for (const event of ["checkout.session.completed", "checkout.session.async_payment_succeeded"]) {
    assert.equal(canGrantCheckoutEntitlement(event, "paid"), true, event);
    for (const paymentStatus of ["unpaid", "no_payment_required", "processing", "", null, undefined]) {
      assert.equal(canGrantCheckoutEntitlement(event, paymentStatus), false,
        event + " must not grant " + String(paymentStatus));
    }
  }
  for (const event of [
    "checkout.session.async_payment_failed",
    "invoice.payment_failed",
    "customer.subscription.created",
    "charge.refunded",
    "checkout.session.expired",
    "",
  ]) {
    assert.equal(canGrantCheckoutEntitlement(event, "paid"), false, event);
  }
});

test("billing seat quantities and exact MXN licensed monthly price are validated", () => {
  for (const quantity of [-1, 0, 1, 4, 5.2, NaN, Infinity, "10", 100001]) {
    assert.equal(validSeatQuantity(quantity), false, String(quantity));
  }
  assert.equal(validSeatQuantity(5), true);
  assert.equal(validSeatQuantity(100000), true);
  const price = {
    currency: "mxn", unit_amount: 35000, billing_scheme: "per_unit",
    recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
  };
  assert.equal(validSeatPrice(price, 35000), true);
  for (const invalid of [
    { ...price, currency: "usd" },
    { ...price, unit_amount: 34999 },
    { ...price, billing_scheme: "tiered" },
    { ...price, transform_quantity: { divide_by: 5 } },
    { ...price, recurring: { ...price.recurring, interval: "year" } },
    { ...price, recurring: { ...price.recurring, usage_type: "metered" } },
  ]) assert.equal(validSeatPrice(invalid, 35000), false);
});

test("all Checkout entitlement branches use the shared paid gate, and webhook verifies the signature", () => {
  const file = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
  assert.match(file, /stripe\.webhooks\.constructEvent\(body, signature, webhookSecret\)/);
  assert.match(file, /const checkoutPaymentConfirmed = canGrantCheckoutEntitlement\(event\.type, session\.payment_status\)/);
  assert.match(file, /garciloga_seat_order && checkoutPaymentConfirmed/);
  assert.match(file, /const paymentConfirmed = checkoutPaymentConfirmed/);
  assert.match(file, /userId && validPlan && checkoutPaymentConfirmed/);
  assert.match(file, /existing\?\.status === "processed"/);
  assert.match(file, /status: "processing"/);
});
